import { beforeEach, describe, expect, it } from 'vitest';
import { isApiError, type ApiError } from '@/api/errors';
import { mockDb, resetMockDb } from '@/mocks/store';
import { dashboardService, reportService } from '@/services/dashboard.service';
import { loanService } from '@/services/loan.service';
import { maintenanceService } from '@/services/maintenance.service';
import { waitlistService } from '@/services/waitlist.service';
import { storeSession } from '@/test/session';

// Regras do backend reproduzidas no modo demonstração, testadas pelos services (como as telas usam).

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (e) {
    if (isApiError(e)) return e;
    throw e;
  }
  throw new Error('esperava erro');
}

function equipment(id: number) {
  const e = mockDb.equipment.find((x) => x.id === id);
  if (!e) throw new Error(`equipamento ${id} não existe`);
  return e;
}

// Blob.text() nem sempre existe no jsdom; FileReader existe.
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

// Bytes crus (o readAsText descarta o BOM ao decodificar).
function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

beforeEach(() => {
  resetMockDb();
  storeSession('ROLE_OPERATOR');
});

describe('empréstimos (RF05/RF07)', () => {
  it('registers a loan pending signature and activates it with the digital signature', async () => {
    const loan = await loanService.create({ beneficiaryId: 10, equipmentId: 17 });
    expect(loan.status).toBe('PENDENTE_ASSINATURA');
    expect(loan.termAvailable).toBe(true);
    expect(equipment(17).status).toBe('EMPRESTADO');

    const signed = await loanService.signDigital(loan.id, { signerName: null });
    expect(signed.status).toBe('ATIVO');
    expect(signed.signatureType).toBe('DIGITAL');
    expect(signed.signedByName).toBe('Sebastião Nogueira Prado');
  });

  it('blocks beneficiaries with overdue loans (RN20)', async () => {
    const error = await failure(loanService.create({ beneficiaryId: 1, equipmentId: 17 }));
    expect(error.status).toBe(422);
    expect(error.detail).toContain('Possui empréstimo em atraso.');
  });

  it('refuses an item reserved for another beneficiary of the queue (RN17)', async () => {
    const error = await failure(loanService.create({ beneficiaryId: 10, equipmentId: 4 }));
    expect(error.status).toBe(409);
  });

  it('requires the legal guardian to sign for a minor (RN06)', async () => {
    const loan = await loanService.create({ beneficiaryId: 16, equipmentId: 17 });
    const error = await failure(
      loanService.signDigital(loan.id, { signerName: 'Pedro Henrique Bortolini' }),
    );
    expect(error.detail).toContain('Cláudia Bortolini');
    const signed = await loanService.signDigital(loan.id, { signerName: null });
    expect(signed.signedByName).toBe('Cláudia Bortolini');
  });

  it('reserves a returned item for the first of the queue, priority first (RN32)', async () => {
    await loanService.registerReturn(1, {
      returnCondition: 'BOM_ESTADO',
      damageDescription: null,
      returnPhotoUrl: null,
      returnDate: null,
    });
    expect(equipment(1).status).toBe('RESERVADO');
    // Marlene (15) tem prioridade e entrou depois de Valdir (14)
    expect(equipment(1).reservedForBeneficiaryId).toBe(15);
    const queue = await waitlistService.list({ type: 'CADEIRA_DE_RODAS', status: 'AGUARDANDO' });
    expect(queue.map((w) => [w.beneficiaryId, w.position])).toEqual([[14, 1]]);
  });

  it('sends damaged returns to maintenance and opens an occurrence (RN24/RN40)', async () => {
    const missing = await failure(
      loanService.registerReturn(4, {
        returnCondition: 'DANIFICADO',
        damageDescription: ' ',
        returnPhotoUrl: null,
        returnDate: null,
      }),
    );
    expect(missing.status).toBe(422);

    const returned = await loanService.registerReturn(4, {
      returnCondition: 'DANIFICADO',
      damageDescription: 'Encosto rasgado.',
      returnPhotoUrl: null,
      returnDate: null,
    });
    expect(returned.status).toBe('DEVOLVIDO');
    expect(equipment(9).status).toBe('EM_MANUTENCAO');
    expect(
      mockDb.maintenances.some((m) => m.originLoanId === 4 && m.status === 'EM_ANDAMENTO'),
    ).toBe(true);
    expect(mockDb.occurrences.some((o) => o.beneficiaryId === 4 && o.status === 'ABERTA')).toBe(
      true,
    );
  });

  it('explains why a loan cannot be renewed and renews inside the window (RN23)', async () => {
    const early = await loanService.get(7);
    expect(early.canRenew).toBe(false);
    expect(early.renewalBlockers?.join(' ')).toContain('Renovação permitida somente a partir de');

    const due = await loanService.get(5);
    expect(due.canRenew).toBe(true);
    const renewed = await loanService.renew(5);
    expect(renewed.renewalCount).toBe(2);
    expect(renewed.renewals).toHaveLength(2);
    expect(renewed.expectedReturnDate > due.expectedReturnDate).toBe(true);
  });

  it('lets only the administrator cancel a loan (RN26)', async () => {
    expect((await failure(loanService.cancel(7, 'Erro de cadastro'))).status).toBe(403);
    storeSession('ROLE_ADMIN');
    const canceled = await loanService.cancel(7, 'Erro de cadastro');
    expect(canceled.status).toBe('CANCELADO');
    expect(equipment(15).status).toBe('DISPONIVEL');
  });

  it('builds the responsibility term as a PDF (RF07)', async () => {
    const file = await loanService.term(1);
    expect(file.fileName).toBe('termo-emprestimo-1.pdf');
    expect(file.blob.type).toBe('application/pdf');
    const text = await readText(file.blob);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});

describe('fila de espera (RF06)', () => {
  it('rejects a second active position for the same type, pointing to it (RN31)', async () => {
    const error = await failure(
      waitlistService.enqueue({ beneficiaryId: 14, equipmentType: 'CADEIRA_DE_RODAS' }),
    );
    expect(error.status).toBe(409);
    expect(error.extras.existingId).toBe(4);
  });

  it('reserves an available item right away when someone joins the queue (RN32)', async () => {
    const entry = await waitlistService.enqueue({ beneficiaryId: 10, equipmentType: 'ANDADOR' });
    expect(entry.status).toBe('RESERVADO');
    expect(entry.reservedPatrimonyNumber).toMatch(/^LCM-AN-/);
  });

  it('moves a declined reservation to the next in line (RN33)', async () => {
    await waitlistService.decline(1);
    expect(equipment(4).reservedForBeneficiaryId).toBe(15);
  });
});

describe('manutenção (RF08)', () => {
  it('opens, records costs and closes as fit, freeing the item', async () => {
    const opened = await maintenanceService.open({
      equipmentId: 18,
      type: 'PREVENTIVA',
      defectDescription: 'Revisão anual.',
      entryDate: null,
      technicalResponsible: 'Oficina',
    });
    expect(equipment(18).status).toBe('EM_MANUTENCAO');
    const withCost = await maintenanceService.addCost(opened.id, {
      type: 'PECA',
      description: 'Ponteiras',
      partReplaced: 'Ponteiras',
      amount: 18.5,
      adjustment: false,
      adjustmentReason: null,
    });
    expect(withCost.totalCost).toBe(18.5);
    expect(
      (await failure(maintenanceService.close(opened.id, { verdict: 'APTO', notes: null }))).status,
    ).toBe(403);

    storeSession('ROLE_ADMIN');
    const closed = await maintenanceService.close(opened.id, { verdict: 'APTO', notes: null });
    expect(closed.status).toBe('CONCLUIDA_APTO');
    expect(equipment(18).status).toBe('DISPONIVEL');
  });
});

describe('painel e relatórios (RF15/RF11)', () => {
  it('hides personal data from the Consulta profile (RN56)', async () => {
    storeSession('ROLE_VIEWER');
    const dashboard = await dashboardService.get();
    expect(dashboard.personalDataHidden).toBe(true);
    expect(dashboard.overdueItems).toBeNull();
    expect(dashboard.overdueLoans).toBe(3);
    expect((await failure(loanService.list())).status).toBe(403);
  });

  it('shows the overdue loans to the team', async () => {
    const dashboard = await dashboardService.get();
    expect(dashboard.overdueItems?.map((i) => i.beneficiaryName)).toContain(
      'Maria das Dores Silveira',
    );
    expect(dashboard.occupancy.loaned).toBe(8);
  });

  it('exports CSV with BOM and semicolons, masking names for Consulta (RN43)', async () => {
    storeSession('ROLE_VIEWER');
    const file = await reportService.download({ type: 'ASSISTIDOS', format: 'CSV' });
    const text = await readText(file.blob);
    const bytes = await readBytes(file.blob);
    expect(file.fileName).toMatch(/^relatorio-assistidos-\d{8}\.csv$/);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(text).toContain('Nome;CPF;Telefone');
    expect(text).not.toContain('Maria das Dores Silveira');
  });
});
