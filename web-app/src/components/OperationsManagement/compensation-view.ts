import { toIsoDateTime } from './management-view';

export interface CompensationRecord {
  id: string;
  operatorId: string;
  commissionRate: string;
  pointsToCopRate: string;
  monthlyGoalPoints?: string | null;
  maxConcurrentProfiles?: number;
  validRange: string | null;
  note?: string | null;
  createdAt?: string;
}

/** Valida la forma mínima que devuelve `GET /users/:id/compensation` (la web no depende de zod). */
export function parseCompensationRecords(raw: unknown): CompensationRecord[] {
  if (!Array.isArray(raw)) throw new Error('La respuesta de compensaciones no es válida.');
  return raw.map((item) => {
    const record = item as Partial<CompensationRecord>;
    if (typeof record?.id !== 'string' || typeof record.commissionRate !== 'string' || typeof record.pointsToCopRate !== 'string') throw new Error('La respuesta de compensaciones no es válida.');
    return record as CompensationRecord;
  });
}

export interface CompensationFormValues {
  commissionPercent: string;
  pointsToCopRate: string;
  monthlyGoalPoints: string;
  /** `datetime-local` en hora de Bogotá; vacío = desde ahora. */
  validFrom: string;
  /** `datetime-local` en hora de Bogotá; vacío = sin fin. */
  validTo: string;
  note: string;
}

export interface CompensationPayload {
  commissionRate: number;
  pointsToCopRate: number;
  monthlyGoalPoints?: number;
  validFrom?: string;
  validTo?: string;
  note?: string;
}

export function percentToRate(percent: string): number {
  return Math.round(Number(percent) * 100) / 10_000;
}

export function rateToPercent(rate: string | number): string {
  return String(Math.round(Number(rate) * 1_000_000) / 10_000);
}

export function buildCompensationPayload(values: CompensationFormValues): CompensationPayload {
  const percent = Number(values.commissionPercent);
  const commissionRate = percentToRate(values.commissionPercent);
  if (!values.commissionPercent.trim() || !Number.isFinite(percent) || percent <= 0 || percent > 100 || commissionRate <= 0) throw new Error('La comisión debe estar entre 0,01 y 100 %.');
  const rate = Number(values.pointsToCopRate);
  if (!values.pointsToCopRate.trim() || !Number.isFinite(rate) || rate <= 0 || rate > 1_000_000) throw new Error('La tasa de conversión debe ser un número mayor que cero.');
  const payload: CompensationPayload = { commissionRate, pointsToCopRate: rate };
  if (values.monthlyGoalPoints.trim()) {
    const goal = Number(values.monthlyGoalPoints);
    if (!Number.isFinite(goal) || goal < 0) throw new Error('La meta mensual no puede ser negativa.');
    payload.monthlyGoalPoints = goal;
  }
  if (values.validFrom) payload.validFrom = toIsoDateTime(values.validFrom);
  if (values.validTo) payload.validTo = toIsoDateTime(values.validTo);
  if (payload.validFrom && payload.validTo && payload.validFrom >= payload.validTo) throw new Error('La vigencia final debe ser posterior a la inicial.');
  const note = values.note.trim();
  if (note) payload.note = note;
  return payload;
}

const BOGOTA_LABEL: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' };

/** Vigencia `tstzrange` de Postgres, admitiendo fin abierto (`[desde,)`), en hora de Bogotá. */
export function compensationRangeLabel(range: string | null): string {
  const match = range ? /^\[([^,]*),([^)]*)\)$/.exec(range.replaceAll('"', '')) : null;
  if (!match) return 'Vigencia no disponible';
  const toDate = (value: string) => new Date(value.trim().replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
  const from = match[1].trim() ? toDate(match[1]) : null;
  const to = match[2].trim() ? toDate(match[2]) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) return 'Vigencia no disponible';
  if (from && !to) return `Desde ${from.toLocaleString('es-CO', BOGOTA_LABEL)}, sin fecha final`;
  if (!from && to) return `Hasta ${to.toLocaleString('es-CO', BOGOTA_LABEL)}`;
  if (!from || !to) return 'Vigencia abierta';
  return `${from.toLocaleString('es-CO', BOGOTA_LABEL)} — ${to.toLocaleString('es-CO', BOGOTA_LABEL)}`;
}
