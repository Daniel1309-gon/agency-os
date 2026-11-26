import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../../services/api-client';
import { errorMessage } from './management-view';
import { PAYROLL_ADJUSTMENT_TYPES, buildPayrollAdjustmentPayload, type PayrollAdjustmentFormValues } from './payroll-view';

interface PayrollAdjustmentFormProps {
  lineId: string;
  operatorName: string;
  onSaved: () => void;
  onCancel: () => void;
}

/** S1: ajuste manual sobre una línea (`POST /payroll/lines/:id/adjustments`, permiso payroll.adjust). */
export function PayrollAdjustmentForm({ lineId, operatorName, onSaved, onCancel }: PayrollAdjustmentFormProps) {
  const [values, setValues] = useState<PayrollAdjustmentFormValues>({ type: 'BONUS', amountCop: '', reason: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const payload = buildPayrollAdjustmentPayload(values);
      await apiClient.request(`/payroll/lines/${lineId}/adjustments`, { method: 'POST', body: JSON.stringify(payload) });
      onSaved();
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos registrar el ajuste.'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="management-form" onSubmit={(event) => void submit(event)} aria-label={`Ajuste para ${operatorName}`}>
      <div className="management-form__heading">
        <div><span className="panel-kicker">Ajuste manual</span><strong>{operatorName}</strong></div>
      </div>
      <div className="management-form__grid">
        <label><span>Tipo</span><select value={values.type} onChange={(event) => setValues((current) => ({ ...current, type: event.target.value as PayrollAdjustmentFormValues['type'] }))}>{PAYROLL_ADJUSTMENT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span>Monto COP</span><input required type="number" step="1" value={values.amountCop} onChange={(event) => setValues((current) => ({ ...current, amountCop: event.target.value }))} placeholder="50000" /></label>
        <label><span>Motivo</span><input required maxLength={1000} value={values.reason} onChange={(event) => setValues((current) => ({ ...current, reason: event.target.value }))} placeholder="Bono por meta cumplida" /></label>
      </div>
      <p className="management-form__hint">Usa un monto negativo para restar. El ajuste queda registrado en la auditoría.</p>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      <div className="management-form__actions">
        <button className="quiet-button" type="button" onClick={onCancel} disabled={isSaving}>Cancelar</button>
        <button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Guardando…' : 'Registrar ajuste'}</button>
      </div>
    </form>
  );
}
