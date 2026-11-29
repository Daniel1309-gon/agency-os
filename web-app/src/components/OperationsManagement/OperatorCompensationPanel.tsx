import { useEffect, useState, type FormEvent } from 'react';
import type { ManagedUser } from '@agency-os/shared';
import { ApiError, apiClient } from '../../services/api-client';
import { errorMessage } from './management-view';
import { buildCompensationPayload, compensationRangeLabel, parseCompensationRecords, rateToPercent, type CompensationFormValues, type CompensationRecord } from './compensation-view';
import { formatPayrollCop } from './payroll-view';

interface OperatorCompensationPanelProps {
  operators: ManagedUser[];
}

function initialValues(): CompensationFormValues {
  return { commissionPercent: '', pointsToCopRate: '', monthlyGoalPoints: '', validFrom: '', validTo: '', note: '' };
}

/** S1 / FR-29: comisión y tasa de conversión individuales por operador (`/users/:id/compensation`). */
export function OperatorCompensationPanel({ operators }: OperatorCompensationPanelProps) {
  const [operatorId, setOperatorId] = useState('');
  const [records, setRecords] = useState<CompensationRecord[]>([]);
  const [values, setValues] = useState<CompensationFormValues>(initialValues);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadRecords(id: string) {
    setIsLoading(true);
    setError(null);
    try {
      setRecords(parseCompensationRecords(await apiClient.request<unknown>(`/users/${id}/compensation`)));
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos cargar la compensación del operador.'));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    setRecords([]);
    setNotice(null);
    if (operatorId) void loadRecords(operatorId);
  }, [operatorId]);

  function updateField<K extends keyof CompensationFormValues>(field: K, value: CompensationFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operatorId) return;
    setIsSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = buildCompensationPayload(values);
      await apiClient.request(`/users/${operatorId}/compensation`, { method: 'POST', body: JSON.stringify(payload) });
      setNotice('Compensación registrada.');
      setValues(initialValues());
      await loadRecords(operatorId);
    } catch (nextError) {
      const message = nextError instanceof ApiError && nextError.status === 409
        ? 'La vigencia se cruza con una compensación existente. Define una vigencia que no se solape.'
        : nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos registrar la compensación.');
      setError(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="management-subpanel" aria-labelledby="compensation-title">
      <h3 id="compensation-title">Compensación por operador · FR-29</h3>
      <div className="management-form__grid">
        <label><span>Operador</span><select value={operatorId} onChange={(event) => setOperatorId(event.target.value)}><option value="">Selecciona un operador</option>{operators.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}</select></label>
      </div>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {operatorId && (isLoading ? <p className="empty-state">Cargando compensación…</p> : records.length === 0 ? (
        <p className="empty-state">Este operador no tiene compensación configurada; el cálculo de nómina lo rechazará hasta que tenga una.</p>
      ) : (
        <div className="management-table" role="table" aria-label="Historial de compensación">
          <div className="management-table__head" role="row">
            <span role="columnheader">Comisión</span>
            <span role="columnheader">Puntos → COP</span>
            <span role="columnheader">Meta mensual</span>
            <span role="columnheader">Vigencia (Bogotá)</span>
            <span role="columnheader">Nota</span>
          </div>
          {records.map((record) => (
            <div className="management-table__row" role="row" key={record.id}>
              <span role="cell">{rateToPercent(record.commissionRate)} %</span>
              <span role="cell">{formatPayrollCop(record.pointsToCopRate)}</span>
              <span role="cell">{record.monthlyGoalPoints ? Number(record.monthlyGoalPoints).toFixed(0) : '—'}</span>
              <span role="cell">{compensationRangeLabel(record.validRange)}</span>
              <span role="cell">{record.note ?? '—'}</span>
            </div>
          ))}
        </div>
      ))}
      {operatorId && (
        <form className="management-form" onSubmit={(event) => void submit(event)}>
          <div className="management-form__heading"><div><span className="panel-kicker">Nueva vigencia</span><strong>Registrar compensación</strong></div></div>
          <div className="management-form__grid">
            <label><span>Comisión (%)</span><input required type="number" min="0.01" max="100" step="0.01" value={values.commissionPercent} onChange={(event) => updateField('commissionPercent', event.target.value)} placeholder="40" /></label>
            <label><span>Tasa puntos → COP</span><input required type="number" min="0" step="0.0001" value={values.pointsToCopRate} onChange={(event) => updateField('pointsToCopRate', event.target.value)} placeholder="100" /></label>
            <label><span>Meta mensual (puntos, opcional)</span><input type="number" min="0" step="1" value={values.monthlyGoalPoints} onChange={(event) => updateField('monthlyGoalPoints', event.target.value)} /></label>
            <label><span>Vigente desde</span><input type="datetime-local" value={values.validFrom} onChange={(event) => updateField('validFrom', event.target.value)} /></label>
            <label><span>Vigente hasta (opcional)</span><input type="datetime-local" value={values.validTo} onChange={(event) => updateField('validTo', event.target.value)} /></label>
            <label><span>Nota</span><input maxLength={1000} value={values.note} onChange={(event) => updateField('note', event.target.value)} /></label>
          </div>
          <p className="management-form__hint">Las horas se interpretan en America/Bogota. Sin fecha inicial rige desde ahora; sin fecha final queda abierta. Las vigencias de un mismo operador no pueden solaparse.</p>
          <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Guardando…' : 'Registrar compensación'}</button></div>
        </form>
      )}
    </section>
  );
}
