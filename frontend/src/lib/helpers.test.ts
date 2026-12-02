import { describe, expect, it } from 'vitest';
import { formatCepInput, formatCpfInput, formatPhoneInput, isValidCpf } from '@/lib/cpf';
import {
  daysUntil,
  describeDue,
  equipmentLabel,
  formatCurrency,
  formatPercent,
  isoDateOffset,
  todayIso,
} from '@/lib/format';
import { isStrongPassword } from '@/lib/password';
import { toQuery } from '@/lib/query';

const NOW = new Date(2026, 11, 1, 10, 0, 0);

describe('cpf', () => {
  it('validates check digits with or without mask', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });

  it('masks while typing', () => {
    expect(formatCpfInput('52998224725')).toBe('529.982.247-25');
    expect(formatCpfInput('5299')).toBe('529.9');
    expect(formatCepInput('85884000')).toBe('85884-000');
    expect(formatPhoneInput('45999990000')).toBe('(45) 99999-0000');
    expect(formatPhoneInput('4532640000')).toBe('(45) 3264-0000');
  });
});

describe('format', () => {
  it('formats money and percentages in pt-BR', () => {
    expect(formatCurrency(1234.5)).toBe('R$ 1.234,50');
    expect(formatCurrency(null)).toBe('R$ 0,00');
    expect(formatPercent(37.5)).toBe('37,5%');
  });

  it('computes local dates and due descriptions', () => {
    expect(todayIso(NOW)).toBe('2026-12-01');
    expect(isoDateOffset(-1, NOW)).toBe('2026-11-30');
    expect(daysUntil('2026-12-04', NOW)).toBe(3);
    expect(describeDue('2026-12-01', NOW)).toBe('vence hoje');
    expect(describeDue('2026-12-02', NOW)).toBe('vence amanhã');
    expect(describeDue('2026-11-28', NOW)).toBe('venceu há 3 dias');
    expect(describeDue(null, NOW)).toBe('');
  });

  it('labels equipment for pickers', () => {
    expect(
      equipmentLabel({
        patrimonyNumber: 'PT-0001',
        typeDescription: 'Andador',
        size: null,
        conditionDescription: 'Bom',
      }),
    ).toBe('PT-0001 — Andador · Bom');
  });
});

describe('query and password', () => {
  it('builds query strings skipping empty values', () => {
    expect(toQuery({ status: 'ATIVO', tipo: undefined, ativo: false, q: '' })).toBe(
      '?status=ATIVO&ativo=false',
    );
    expect(toQuery({})).toBe('');
    expect(toQuery({ q: 'a b' })).toBe('?q=a+b');
  });

  it('accepts only strong passwords (RN57)', () => {
    expect(isStrongPassword('Lions@123')).toBe(true);
    expect(isStrongPassword('lions@123')).toBe(false);
    expect(isStrongPassword('Lions1234')).toBe(false);
    expect(isStrongPassword('Li@1')).toBe(false);
  });
});
