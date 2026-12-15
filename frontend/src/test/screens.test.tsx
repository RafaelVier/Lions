import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetMockDb } from '@/mocks/store';
import { renderApp } from '@/test/renderApp';

// Telas de ponta a ponta sobre os dados de exemplo (VITE_USE_MOCKS=true nos testes).
beforeEach(() => resetMockDb());

describe('telas', () => {
  it('shows the dashboard indicators and the overdue beneficiaries (RF15)', async () => {
    renderApp('/', { role: 'ROLE_ADMIN' });
    expect(await screen.findByRole('region', { name: 'Taxa de ocupação' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Itens em atraso' })).toHaveTextContent('3');
    expect(screen.getByRole('link', { name: 'Maria das Dores Silveira' })).toHaveAttribute(
      'href',
      '/emprestimos?emprestimo=1',
    );
  });

  it('hides personal data on the dashboard for the Consulta profile (RN56)', async () => {
    renderApp('/', { role: 'ROLE_VIEWER' });
    expect(await screen.findByText(/ficam ocultos para o perfil Consulta/)).toBeInTheDocument();
    expect(screen.queryByText('Maria das Dores Silveira')).not.toBeInTheDocument();
  });

  it('filters the stock by text (RF03)', async () => {
    renderApp('/estoque', { role: 'ROLE_OPERATOR' });
    expect(await screen.findByRole('link', { name: 'LCM-CR-0001' })).toBeInTheDocument();
    // o campo da página (o do topo é um searchbox com o mesmo nome)
    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar' }), 'banho');
    expect(screen.queryByRole('link', { name: 'LCM-CR-0001' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'LCM-CB-0001' })).toBeInTheDocument();
  });

  it('opens the stock search from the top bar', async () => {
    const { router } = renderApp('/', { role: 'ROLE_ADMIN' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'LCM-MU{Enter}');
    expect(router.state.location.pathname).toBe('/estoque');
    expect(await screen.findByRole('link', { name: 'LCM-MU-0001' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'LCM-CR-0001' })).not.toBeInTheDocument();
  });

  it('shows only the operations allowed for the item (RN15)', async () => {
    renderApp('/estoque/LCM-AN-0004', { role: 'ROLE_OPERATOR' });
    expect(await screen.findByRole('button', { name: 'Registrar empréstimo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir manutenção' })).toBeInTheDocument();
    // baixa é só do administrador
    expect(screen.queryByRole('button', { name: 'Dar baixa' })).not.toBeInTheDocument();
  });

  it('registers a loan and the digital signature through the screens (RF05/RF07)', async () => {
    const user = userEvent.setup();
    renderApp('/emprestimos', { role: 'ROLE_OPERATOR' });
    await user.click(await screen.findByRole('button', { name: 'Novo empréstimo' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo empréstimo' });

    await user.type(within(dialog).getByLabelText('Beneficiário'), 'Sebastião');
    await user.click(
      await within(dialog).findByRole('button', { name: /Sebastião Nogueira Prado/ }),
    );
    await user.selectOptions(within(dialog).getByLabelText('Tipo'), 'ANDADOR');
    const select = within(dialog).getByLabelText('Equipamento');
    await within(dialog).findByRole('option', { name: /LCM-AN-0004/ });
    await user.selectOptions(select, within(dialog).getByRole('option', { name: /LCM-AN-0004/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Registrar empréstimo' }));

    const detail = await screen.findByRole('dialog', { name: 'Empréstimo nº 11' });
    expect(await within(detail).findByText('Assinatura do termo')).toBeInTheDocument();
    await user.click(within(detail).getByLabelText(/Confirmo que o assinante leu o termo/));
    await user.click(within(detail).getByRole('button', { name: 'Registrar aceite digital' }));
    expect(await within(detail).findByText('Ativo')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Registrar devolução' })).toBeInTheDocument();
  });

  it('explains why an overdue loan cannot be renewed (RN23)', async () => {
    renderApp('/emprestimos?emprestimo=1', { role: 'ROLE_OPERATOR' });
    const detail = await screen.findByRole('dialog', { name: 'Empréstimo nº 1' });
    expect(
      await within(detail).findByText('Empréstimo em atraso não pode ser renovado.'),
    ).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Renovar' })).toBeDisabled();
  });

  it('shows why a beneficiary is blocked and the occurrence (RF09)', async () => {
    renderApp('/beneficiarios/9', { role: 'ROLE_ADMIN' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ana Beatriz Lacerda' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Possui ocorrência aberta (dano ou inadimplência).'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Ocorrências/ }));
    expect(screen.getByRole('button', { name: 'Resolver ocorrência' })).toBeInTheDocument();
  });

  it('lists the queue with reservations and the allocation assistant for admins (RF06/RF13)', async () => {
    renderApp('/fila', { role: 'ROLE_ADMIN' });
    expect(
      await screen.findByRole('heading', { name: 'Assistente de alocação' }),
    ).toBeInTheDocument();
    // aparece na fila e na sugestão do assistente (é a próxima a receber reserva)
    expect(
      (await screen.findAllByRole('link', { name: 'Marlene Souza Kruger' })).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Registrar retirada' }).length).toBeGreaterThan(0);
  });

  it('filters the notification history by the due-date reminders (RF12)', async () => {
    renderApp('/notificacoes', { role: 'ROLE_ADMIN' });
    await userEvent.click(await screen.findByRole('tab', { name: 'Histórico' }));
    const type = screen.getByRole('combobox', { name: 'Tipo' });
    expect(
      within(type).getByRole('option', { name: 'Lembrete 7 dias antes do vencimento' }),
    ).toBeInTheDocument();
    expect(
      within(type).getByRole('option', { name: 'Lembrete 1 dia antes do vencimento' }),
    ).toBeInTheDocument();
  });

  it('answers questions from the help base (RF13/RF14)', async () => {
    renderApp('/ajuda', { role: 'ROLE_OPERATOR' });
    await userEvent.type(screen.getByLabelText('Sua dúvida'), 'como renovar');
    await userEvent.click(screen.getByRole('button', { name: 'Perguntar' }));
    expect(
      await screen.findByText('Renovação a partir de 7 dias antes do vencimento'),
    ).toBeInTheDocument();
  });
});
