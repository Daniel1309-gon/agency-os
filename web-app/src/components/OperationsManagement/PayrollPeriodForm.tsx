import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../../services/api-client';
import { errorMessage } from './management-view';
import { buildPayrollPeriodPayload, type PayrollPeriodFormValues } from './payroll-view';

interface PayrollPeriodFormProps {
  onCreated: () => void;
}

function initialValues(): PayrollPeriodFormValues {
  return { name: '', startsOn: '', endsOn: '', defaultPointsToCopRate: '' };
}

/** S1: crear un periodo de nómina (`POST /payroll/periods`, permiso payroll.configure). */
export function PayrollPeriodForm({ onCreated }: PayrollPeriodFormProps) {
  const [values, setValues] = useState<PayrollPeriodFormValues>(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function updateField<K extends keyof PayrollPeriodFormValues>(field: K, value: PayrollPeriodFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = buildPayrollPeriodPayload(values);
      await apiClient.request('/payroll/periods', { method: 'POST', body: JSON.stringify(payload) });
      setNotice(`Periodo «${payload.name}» creado.`);
      setValues(initialValues());
      onCreated();
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos crear el periodo.'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="panel management-form" onSubmit={(event) => void submit(event)}>
      <div className="management-form__heading">
        <div><span className="panel-kicker">Liquidación</span><strong>Crear periodo de nómina</strong></div>
      </div>
      <div className="management-form__grid">
        <label><span>Nombre</span><input required maxLength={120} value={values.name} onChange={(event) => updateField('name', event.target.value)} placeholder="Diciembre 2026" /></label>
        <label><span>Inicio</span><input required type="date" value={values.startsOn} onChange={(event) => updateField('startsOn', event.target.value)} /></label>
        <label><span>Fin</span><input required type="date" value={values.endsOn} onChange={(event) => updateField('endsOn', event.target.value)} /></label>
        <label><span>Tasa puntos → COP por defecto</span><input required type="number" min="0" step="0.0001" value={values.defaultPointsToCopRate} onChange={(event) => updateField('defaultPointsToCopRate', event.target.value)} placeholder="100" /></label>
      </div>
      <p className="management-form__hint">Las fechas son días calendario de Bogotá, ambos incluidos.</p>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}
      <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Creando…' : 'Crear periodo'}</button></div>
    </form>
  );
}
