import {
  payrollLineRecordSchema,
  payrollPeriodRecordSchema,
  payrollPeriodStatusSchema,
  type PayrollLineRecord,
  type PayrollPeriodRecord,
  type PayrollPeriodStatus,
} from '@agency-os/shared';

export {
  payrollLineRecordSchema,
  payrollPeriodRecordSchema,
  payrollPeriodStatusSchema,
  type PayrollLineRecord,
  type PayrollPeriodRecord,
  type PayrollPeriodStatus,
};

const STATUS_LABELS: Record<PayrollPeriodStatus, string> = {
  OPEN: 'Abierto',
  LOCKED: 'Bloqueado',
  CLOSED: 'Cerrado',
  PAID: 'Pagado',
};

export function payrollStatusLabel(status: PayrollPeriodStatus): string {
  return STATUS_LABELS[status];
}

export function canExportPayroll(permissions: readonly string[]): boolean {
  return permissions.includes('*') || permissions.includes('payroll.configure');
}

export function defaultExportFilename(period: Pick<PayrollPeriodRecord, 'startsOn' | 'endsOn'>): string {
  return `payroll-${period.startsOn}_${period.endsOn}.xlsx`;
}

export function formatPayrollCop(value: string | number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function holds(permissions: readonly string[], permission: string): boolean {
  return permissions.includes('*') || permissions.includes(permission);
}

export interface PayrollPeriodActions {
  compute: boolean;
  lock: boolean;
  close: boolean;
  adjust: boolean;
}

/** Acciones visibles según el estado del periodo y los permisos del usuario (OPEN → calcular/bloquear/ajustar, LOCKED → cerrar). */
export function payrollPeriodActions(status: PayrollPeriodStatus, permissions: readonly string[]): PayrollPeriodActions {
  const isOpen = status === 'OPEN';
  return {
    compute: isOpen && holds(permissions, 'payroll.configure'),
    lock: isOpen && holds(permissions, 'payroll.close'),
    close: status === 'LOCKED' && holds(permissions, 'payroll.close'),
    adjust: isOpen && holds(permissions, 'payroll.adjust'),
  };
}

export function canConfigurePayroll(permissions: readonly string[]): boolean {
  return holds(permissions, 'payroll.configure');
}

export interface PayrollPeriodFormValues {
  name: string;
  startsOn: string;
  endsOn: string;
  defaultPointsToCopRate: string;
}

export interface PayrollPeriodPayload {
  name: string;
  startsOn: string;
  endsOn: string;
  defaultPointsToCopRate: number;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function buildPayrollPeriodPayload(values: PayrollPeriodFormValues): PayrollPeriodPayload {
  const name = values.name.trim();
  if (!name) throw new Error('Escribe el nombre del periodo.');
  if (!DATE_PATTERN.test(values.startsOn) || !DATE_PATTERN.test(values.endsOn)) throw new Error('Indica las fechas de inicio y fin del periodo.');
  if (values.endsOn < values.startsOn) throw new Error('La fecha final debe ser igual o posterior a la inicial.');
  const rate = Number(values.defaultPointsToCopRate);
  if (!values.defaultPointsToCopRate.trim() || !Number.isFinite(rate) || rate <= 0 || rate > 1_000_000) throw new Error('La tasa de conversión debe ser un número mayor que cero.');
  return { name, startsOn: values.startsOn, endsOn: values.endsOn, defaultPointsToCopRate: rate };
}

export const PAYROLL_ADJUSTMENT_TYPES = [
  { value: 'BONUS', label: 'Bonificación' },
  { value: 'PENALTY', label: 'Descuento' },
  { value: 'ADVANCE', label: 'Anticipo' },
  { value: 'CORRECTION', label: 'Corrección' },
] as const;

export type PayrollAdjustmentType = (typeof PAYROLL_ADJUSTMENT_TYPES)[number]['value'];

export interface PayrollAdjustmentFormValues {
  type: PayrollAdjustmentType;
  amountCop: string;
  reason: string;
}

export function buildPayrollAdjustmentPayload(values: PayrollAdjustmentFormValues): { type: PayrollAdjustmentType; amountCop: number; reason: string } {
  const amount = Number(values.amountCop);
  if (!values.amountCop.trim() || !Number.isFinite(amount) || amount === 0) throw new Error('El monto debe ser un número distinto de cero.');
  const reason = values.reason.trim();
  if (!reason) throw new Error('Escribe el motivo del ajuste.');
  return { type: values.type, amountCop: amount, reason };
}

export function operatorDisplayName(names: ReadonlyMap<string, string>, operatorId: string): string {
  return names.get(operatorId) ?? operatorId.slice(0, 8);
}
