import { describe, expect, it } from 'vitest';
import { buildPayrollAdjustmentPayload, buildPayrollPeriodPayload, canExportPayroll, defaultExportFilename, formatPayrollCop, operatorDisplayName, payrollLineRecordSchema, payrollPeriodActions, payrollPeriodRecordSchema, payrollStatusLabel } from './payroll-view';

describe('payroll management view model (A12)', () => {
  it('parses full period and line records returned by the payroll API', () => {
    const period = payrollPeriodRecordSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Noviembre 2026',
      startsOn: '2026-11-01',
      endsOn: '2026-11-30',
      status: 'OPEN',
      defaultPointsToCopRate: '100.0000',
      lockedAt: null,
      closedAt: null,
      paidAt: null,
      createdBy: '44444444-4444-4444-8444-444444444444',
      createdAt: '2026-11-01T00:00:00.000Z',
    });
    expect(defaultExportFilename(period)).toBe('payroll-2026-11-01_2026-11-30.xlsx');
    expect(payrollStatusLabel(period.status)).toBe('Abierto');

    const line = payrollLineRecordSchema.parse({
      id: '22222222-2222-4222-8222-222222222222',
      periodId: period.id,
      operatorId: '33333333-3333-4333-8333-333333333333',
      pointsTotal: '120.5000',
      commissionRateSnapshot: '0.4000',
      pointsToCopRateSnapshot: '100.0000',
      grossCop: '12050.00',
      netCop: '4820.00',
      cafeteriaDebitCop: '1500.00',
      status: 'DRAFT',
      version: 1,
      computedAt: '2026-11-22T18:00:00.000Z',
    });
    expect(line.cafeteriaDebitCop).toBe('1500.00');
  });

  it('gates Excel export strictly to wildcard or payroll.configure', () => {
    expect(canExportPayroll(['*'])).toBe(true);
    expect(canExportPayroll(['payroll.read', 'payroll.configure'])).toBe(true);
    expect(canExportPayroll(['payroll.read'])).toBe(false);
    expect(canExportPayroll([])).toBe(false);
  });

  it('formats COP currency amounts cleanly', () => {
    expect(formatPayrollCop('13500.00')).toMatch(/13[.,]500/);
  });
});

describe('payroll administration rules (S1)', () => {
  it('shows compute and lock only for OPEN periods and close only for LOCKED ones', () => {
    expect(payrollPeriodActions('OPEN', ['*'])).toEqual({ compute: true, lock: true, close: false, adjust: true });
    expect(payrollPeriodActions('LOCKED', ['*'])).toEqual({ compute: false, lock: false, close: true, adjust: false });
    expect(payrollPeriodActions('CLOSED', ['*'])).toEqual({ compute: false, lock: false, close: false, adjust: false });
  });

  it('requires the matching permission for each action', () => {
    expect(payrollPeriodActions('OPEN', ['payroll.configure'])).toEqual({ compute: true, lock: false, close: false, adjust: false });
    expect(payrollPeriodActions('OPEN', ['payroll.close'])).toEqual({ compute: false, lock: true, close: false, adjust: false });
    expect(payrollPeriodActions('OPEN', ['payroll.adjust'])).toEqual({ compute: false, lock: false, close: false, adjust: true });
    expect(payrollPeriodActions('LOCKED', ['payroll.read'])).toEqual({ compute: false, lock: false, close: false, adjust: false });
  });

  it('builds a valid period payload', () => {
    expect(buildPayrollPeriodPayload({ name: ' Noviembre ', startsOn: '2026-11-01', endsOn: '2026-11-30', defaultPointsToCopRate: '100' }))
      .toEqual({ name: 'Noviembre', startsOn: '2026-11-01', endsOn: '2026-11-30', defaultPointsToCopRate: 100 });
  });

  it('rejects an empty name, inverted dates and a non-positive rate', () => {
    const base = { name: 'Nov', startsOn: '2026-11-01', endsOn: '2026-11-30', defaultPointsToCopRate: '100' };
    expect(() => buildPayrollPeriodPayload({ ...base, name: '  ' })).toThrow('Escribe el nombre del periodo.');
    expect(() => buildPayrollPeriodPayload({ ...base, endsOn: '2026-10-31' })).toThrow('La fecha final debe ser igual o posterior a la inicial.');
    expect(() => buildPayrollPeriodPayload({ ...base, defaultPointsToCopRate: '0' })).toThrow('La tasa de conversión debe ser un número mayor que cero.');
  });

  it('builds an adjustment payload and rejects zero or missing reason', () => {
    expect(buildPayrollAdjustmentPayload({ type: 'BONUS', amountCop: '5000', reason: ' Meta ' })).toEqual({ type: 'BONUS', amountCop: 5000, reason: 'Meta' });
    expect(() => buildPayrollAdjustmentPayload({ type: 'BONUS', amountCop: '0', reason: 'x' })).toThrow('El monto debe ser un número distinto de cero.');
    expect(() => buildPayrollAdjustmentPayload({ type: 'BONUS', amountCop: '10', reason: ' ' })).toThrow('Escribe el motivo del ajuste.');
  });

  it('falls back to a short id when the operator name is unknown', () => {
    const names = new Map([['33333333-3333-4333-8333-333333333333', 'Ana Pérez']]);
    expect(operatorDisplayName(names, '33333333-3333-4333-8333-333333333333')).toBe('Ana Pérez');
    expect(operatorDisplayName(names, '99999999-3333-4333-8333-333333333333')).toBe('99999999');
  });
});
