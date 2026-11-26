import type { ManagedDevice } from '@agency-os/shared';
import { toIsoDateTime } from '../OperationsManagement/management-view';
import { formatSecurityDate } from './security-view';

export type DeviceKind = ManagedDevice['deviceKind'];

export interface StationForm {
  hostname: string;
  label: string;
  deviceKind: DeviceKind;
}

export interface CertificateForm {
  certFingerprint: string;
  /** Value of a datetime-local input, or empty. */
  certNotAfter: string;
}

export type Validation<T> = { ok: true; body: T } | { ok: false; error: string };

/** Accepts the common "AB:CD:…" display form; the backend only trims and lowercases. */
export function normalizeCertFingerprint(value: string): string {
  return value.replace(/[\s:]/g, '').toLowerCase();
}

export function validateStationForm(form: StationForm): Validation<StationForm> {
  const hostname = form.hostname.trim();
  const label = form.label.trim();
  if (!hostname) return { ok: false, error: 'Indica el nombre de equipo (hostname).' };
  if (hostname.length > 255) return { ok: false, error: 'El hostname admite máximo 255 caracteres.' };
  if (!label) return { ok: false, error: 'Indica una etiqueta para el equipo.' };
  if (label.length > 160) return { ok: false, error: 'La etiqueta admite máximo 160 caracteres.' };
  return { ok: true, body: { hostname, label, deviceKind: form.deviceKind === 'ADMIN' ? 'ADMIN' : 'STATION' } };
}

export function validateCertificateForm(form: CertificateForm): Validation<{ certFingerprint: string; certNotAfter?: string }> {
  const certFingerprint = normalizeCertFingerprint(form.certFingerprint);
  if (!/^[0-9a-f]{64}$/.test(certFingerprint)) return { ok: false, error: 'La huella debe ser el SHA-256 del certificado: 64 caracteres hexadecimales.' };
  if (!form.certNotAfter.trim()) return { ok: true, body: { certFingerprint } };
  try {
    return { ok: true, body: { certFingerprint, certNotAfter: toIsoDateTime(form.certNotAfter.trim()) } };
  } catch {
    return { ok: false, error: 'La fecha de vencimiento no es válida.' };
  }
}

/** The backend only accepts certificates for approved devices. */
export function canRegisterCertificate(status: ManagedDevice['status']): boolean {
  return status === 'APPROVED';
}

export function enrollmentCodeNotice(expiresAt: string): string {
  return `Este código solo se muestra ahora y es de un solo uso; vence ${formatSecurityDate(expiresAt)}. `
    + 'Entrégalo por un canal seguro al técnico que instala la PC: el instalador del agente lo canjea con --enroll-code-file. '
    + 'No lo guardes en el instalador ni en chats. Si vence, crea otro registro.';
}
