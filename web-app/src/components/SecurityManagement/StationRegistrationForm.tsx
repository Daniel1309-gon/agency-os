import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../../services/api-client';
import { enrollmentCodeNotice, validateStationForm, type StationForm } from './station-registration-view';

interface StationRegistrationFormProps {
  onClose: () => void;
  onCreated: () => void;
}

interface CreatedStation {
  label: string;
  enrollmentCode: string;
  enrollmentCodeExpiresAt: string;
}

const EMPTY_FORM: StationForm = { hostname: '', label: '', deviceKind: 'STATION' };

/** The one-time code lives only in this component's state; it disappears on unmount. */
export function StationRegistrationForm({ onClose, onCreated }: StationRegistrationFormProps) {
  const [form, setForm] = useState<StationForm>(EMPTY_FORM);
  const [created, setCreated] = useState<CreatedStation | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateStationForm(form);
    if (!result.ok) { setError(result.error); return; }
    setIsSaving(true);
    setError(null);
    try {
      const response = await apiClient.request<CreatedStation>('/devices', { method: 'POST', body: JSON.stringify(result.body) });
      setCreated({ label: response.label, enrollmentCode: response.enrollmentCode, enrollmentCodeExpiresAt: String(response.enrollmentCodeExpiresAt) });
      setForm(EMPTY_FORM);
      onCreated();
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : 'No pudimos registrar el equipo.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="management-form" onSubmit={(event) => void submit(event)}>
      <div className="management-form__heading"><div><span className="panel-kicker">Nueva estación</span><strong>Registra un equipo y genera su código de enrolamiento</strong></div><button className="quiet-button" type="button" onClick={onClose}>Cerrar</button></div>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      {created ? <div role="status">
        <p className="form-notice">{created.label} quedó registrado como pendiente.</p>
        <label><span>Código de enrolamiento</span><input readOnly value={created.enrollmentCode} autoComplete="off" spellCheck={false} onFocus={(event) => event.currentTarget.select()} /></label>
        <p className="management-form__hint">{enrollmentCodeNotice(created.enrollmentCodeExpiresAt)}</p>
        <div className="management-form__actions"><button className="primary-button" type="button" onClick={onClose}>Ya lo entregué, cerrar</button></div>
      </div> : <>
        <div className="management-form__grid">
          <label><span>Hostname</span><input required maxLength={255} value={form.hostname} onChange={(event) => setForm((current) => ({ ...current, hostname: event.target.value }))} placeholder="PC-OFICINA-01" /></label>
          <label><span>Etiqueta</span><input required maxLength={160} value={form.label} onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} placeholder="Estación 1" /></label>
          <label><span>Tipo</span><select value={form.deviceKind} onChange={(event) => setForm((current) => ({ ...current, deviceKind: event.target.value === 'ADMIN' ? 'ADMIN' : 'STATION' }))}><option value="STATION">Estación</option><option value="ADMIN">Administrativo</option></select></label>
        </div>
        <p className="management-form__hint">El equipo queda pendiente hasta que el instalador canjee el código con el certificado de la PC.</p>
        <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Registrando…' : 'Registrar equipo'} <span aria-hidden="true">↗</span></button></div>
      </>}
    </form>
  );
}
