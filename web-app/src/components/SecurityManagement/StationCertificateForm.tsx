import { useState, type FormEvent } from 'react';
import type { ManagedDevice } from '@agency-os/shared';
import { ApiError, apiClient } from '../../services/api-client';
import { validateCertificateForm, type CertificateForm } from './station-registration-view';

interface StationCertificateFormProps {
  device: ManagedDevice;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function StationCertificateForm({ device, onClose, onSaved }: StationCertificateFormProps) {
  const [form, setForm] = useState<CertificateForm>({ certFingerprint: '', certNotAfter: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateCertificateForm(form);
    if (!result.ok) { setError(result.error); return; }
    setIsSaving(true);
    setError(null);
    try {
      await apiClient.request(`/devices/${device.id}/certificate`, { method: 'POST', body: JSON.stringify(result.body) });
      onSaved(`El certificado de ${device.label} quedó registrado.`);
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : 'No pudimos registrar el certificado.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="management-form" onSubmit={(event) => void submit(event)}>
      <div className="management-form__heading"><div><span className="panel-kicker">Certificado</span><strong>Registra la huella del certificado de {device.label}</strong></div><button className="quiet-button" type="button" onClick={onClose}>Cerrar</button></div>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      <div className="management-form__grid">
        <label><span>Huella SHA-256</span><input required value={form.certFingerprint} autoComplete="off" spellCheck={false} onChange={(event) => setForm((current) => ({ ...current, certFingerprint: event.target.value }))} placeholder="64 caracteres hexadecimales (se aceptan dos puntos)" /></label>
        <label><span>Vencimiento opcional (hora de Bogotá)</span><input type="datetime-local" value={form.certNotAfter} onChange={(event) => setForm((current) => ({ ...current, certNotAfter: event.target.value }))} /></label>
      </div>
      <p className="management-form__hint">Es el SHA-256 del certificado en formato DER. Reemplaza la huella anterior: la PC dejará de autenticarse con el certificado viejo.</p>
      <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Guardando…' : 'Registrar certificado'} <span aria-hidden="true">↗</span></button></div>
    </form>
  );
}
