import { describe, expect, it } from 'vitest';
import { buildCompensationPayload, compensationRangeLabel, parseCompensationRecords, rateToPercent, percentToRate } from './compensation-view';

describe('operator compensation form (S1, FR-29)', () => {
  it('converts between percent in the UI and the 0–1 rate of the API', () => {
    expect(percentToRate('40')).toBe(0.4);
    expect(percentToRate('12.5')).toBe(0.125);
    expect(rateToPercent('0.4000')).toBe('40');
    expect(rateToPercent('0.1250')).toBe('12.5');
  });

  it('builds the payload with Bogota times and omits empty optional fields', () => {
    expect(buildCompensationPayload({ commissionPercent: '40', pointsToCopRate: '100', monthlyGoalPoints: '', validFrom: '2026-12-01T00:00', validTo: '', note: '' }))
      .toEqual({ commissionRate: 0.4, pointsToCopRate: 100, validFrom: '2026-12-01T05:00:00.000Z' });
    expect(buildCompensationPayload({ commissionPercent: '35', pointsToCopRate: '120', monthlyGoalPoints: '5000', validFrom: '', validTo: '2027-01-01T00:00', note: ' Ajuste ' }))
      .toEqual({ commissionRate: 0.35, pointsToCopRate: 120, monthlyGoalPoints: 5000, validTo: '2027-01-01T05:00:00.000Z', note: 'Ajuste' });
  });

  it('rejects a commission outside [0.01, 100], a non-positive rate and an inverted range', () => {
    const base = { commissionPercent: '40', pointsToCopRate: '100', monthlyGoalPoints: '', validFrom: '', validTo: '', note: '' };
    expect(() => buildCompensationPayload({ ...base, commissionPercent: '0' })).toThrow('La comisión debe estar entre 0,01 y 100 %.');
    expect(() => buildCompensationPayload({ ...base, commissionPercent: '0.004' })).toThrow('La comisión debe estar entre 0,01 y 100 %.');
    expect(() => buildCompensationPayload({ ...base, commissionPercent: '101' })).toThrow('La comisión debe estar entre 0,01 y 100 %.');
    expect(() => buildCompensationPayload({ ...base, pointsToCopRate: '-1' })).toThrow('La tasa de conversión debe ser un número mayor que cero.');
    expect(() => buildCompensationPayload({ ...base, monthlyGoalPoints: '-5' })).toThrow('La meta mensual no puede ser negativa.');
    expect(() => buildCompensationPayload({ ...base, validFrom: '2027-01-01T00:00', validTo: '2026-12-01T00:00' })).toThrow('La vigencia final debe ser posterior a la inicial.');
  });
});

describe('compensation records parsing', () => {
  it('accepts API rows and rejects malformed responses', () => {
    const row = { id: '1', operatorId: '2', commissionRate: '0.4000', pointsToCopRate: '100.0000', validRange: '["2026-12-01 05:00:00+00",)' };
    expect(parseCompensationRecords([row])).toEqual([row]);
    expect(() => parseCompensationRecords({})).toThrow('La respuesta de compensaciones no es válida.');
  });
});

describe('compensation validity label', () => {
  it('shows Bogota dates and an open end', () => {
    expect(compensationRangeLabel('["2026-12-01 05:00:00+00",)')).toMatch(/^Desde 01.*dic.*2026.*sin fecha final$/);
    expect(compensationRangeLabel('["2026-12-01 05:00:00+00","2027-01-01 05:00:00+00")')).toMatch(/^01.*dic.*2026.*—.*01.*ene.*2027/);
    expect(compensationRangeLabel('["2026-11-01 05:00:00.123456+00",)')).toContain('sin fecha final');
    expect(compensationRangeLabel('["2026-11-01 00:00:00-05","2026-12-01 00:00:00-05")')).toContain('—');
    expect(compensationRangeLabel('empty')).toBe('Vigencia no disponible');
    expect(compensationRangeLabel(null)).toBe('Vigencia no disponible');
  });
});
