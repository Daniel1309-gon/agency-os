import { useCallback, useEffect, useState } from 'react';
import { managedUserSchema, type ManagedUser, type UserSummary } from '@agency-os/shared';
import { ApiError, apiClient } from '../../services/api-client';
import { canManage, errorMessage } from './management-view';
import { OperatorCompensationPanel } from './OperatorCompensationPanel';
import { PayrollAdjustmentForm } from './PayrollAdjustmentForm';
import { PayrollPeriodForm } from './PayrollPeriodForm';
import {
  canConfigurePayroll,
  canExportPayroll,
  defaultExportFilename,
  formatPayrollCop,
  operatorDisplayName,
  payrollPeriodActions,
  payrollLineRecordSchema,
  payrollPeriodRecordSchema,
  payrollStatusLabel,
  type PayrollLineRecord,
  type PayrollPeriodRecord,
} from './payroll-view';

interface PayrollManagementProps {
  accessToken: string | null;
  user: UserSummary;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** A12 (FR-31): listado de periodos de nómina, detalle de líneas y descarga Excel (.xlsx). */
export function PayrollManagement({ accessToken, user }: PayrollManagementProps) {
  const [periods, setPeriods] = useState<PayrollPeriodRecord[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriodRecord | null>(null);
  const [lines, setLines] = useState<PayrollLineRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingLinesId, setLoadingLinesId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; action: 'lock' | 'close' } | null>(null);
  const [adjustingLineId, setAdjustingLineId] = useState<string | null>(null);

  const allowExport = canExportPayroll(user.permissions);
  const allowConfigure = canConfigurePayroll(user.permissions);
  const operatorNames = new Map(users.map((item) => [item.id, item.fullName]));
  const operators = users.filter((item) => item.roleCode === 'OPERADOR' && item.status === 'ACTIVE');

  const loadPeriods = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const raw = await apiClient.request<unknown>('/payroll/periods');
      setPeriods(payrollPeriodRecordSchema.array().parse(raw));
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos cargar los periodos de nómina.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(managedUserSchema.array().parse(await apiClient.request<unknown>('/users')));
    } catch {
      // Sin users.read la tabla muestra el identificador corto; no bloquea la nómina.
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    void loadPeriods();
    if (canManage(user.permissions, 'users.read')) void loadUsers();
  }, [accessToken, loadPeriods, loadUsers, user.permissions]);

  async function runPeriodAction(period: PayrollPeriodRecord, action: 'compute' | 'lock' | 'close') {
    setBusyAction(`${period.id}:${action}`);
    setError(null);
    setNotice(null);
    try {
      await apiClient.request(`/payroll/periods/${period.id}/${action}`, { method: 'POST' });
      const labels = { compute: 'calculado', lock: 'bloqueado', close: 'cerrado' } as const;
      setNotice(`Periodo «${period.name}» ${labels[action]}.`);
      setConfirming(null);
      await loadPeriods();
      if (selectedPeriod?.id === period.id || action === 'compute') await inspectPeriod({ ...period, status: action === 'lock' ? 'LOCKED' : action === 'close' ? 'CLOSED' : period.status });
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos completar la acción sobre el periodo.'));
    } finally {
      setBusyAction(null);
    }
  }

  async function inspectPeriod(period: PayrollPeriodRecord) {
    setLoadingLinesId(period.id);
    setError(null);
    try {
      const raw = await apiClient.request<unknown>(`/payroll/periods/${period.id}/lines`);
      setLines(payrollLineRecordSchema.array().parse(raw));
      setSelectedPeriod(period);
      setAdjustingLineId(null);
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos cargar las líneas del periodo.'));
    } finally {
      setLoadingLinesId(null);
    }
  }

  async function exportExcel(period: PayrollPeriodRecord) {
    setExportingId(period.id);
    setError(null);
    setNotice(null);
    try {
      const { blob, filename } = await apiClient.requestBlob(`/payroll/periods/${period.id}/export`);
      const resolvedFilename = filename ?? defaultExportFilename(period);
      triggerBrowserDownload(blob, resolvedFilename);
      setNotice(`Archivo ${resolvedFilename} descargado correctamente.`);
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos exportar la nómina a Excel.'));
    } finally {
      setExportingId(null);
    }
  }

  return (
    <section className="panel management-panel" id="payroll" aria-labelledby="payroll-title">
      <header className="panel-header">
        <div>
          <p className="panel-kicker">Liquidación · FR-31</p>
          <h2 id="payroll-title">Periodos de nómina</h2>
        </div>
        <button className="quiet-button" type="button" onClick={() => void loadPeriods()} disabled={isLoading}>
          Actualizar <span aria-hidden="true">↻</span>
        </button>
      </header>

      <p className="management-panel__note">
        Consulta los periodos liquidados y descarga el archivo Excel oficial (.xlsx) con el resumen del periodo, ajustes y descuentos de cafetería.
        Un periodo abierto se calcula y se bloquea; uno bloqueado se cierra. Bloquear y cerrar no se pueden deshacer.
      </p>

      {allowConfigure && <PayrollPeriodForm onCreated={() => void loadPeriods()} />}

      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}

      {isLoading ? (
        <p className="empty-state">Cargando periodos de nómina…</p>
      ) : periods.length === 0 ? (
        <p className="empty-state">No hay periodos de nómina registrados todavía.</p>
      ) : (
        <div className="management-table payroll-periods-table" role="table" aria-label="Periodos de nómina">
          <div className="management-table__head" role="row">
            <span role="columnheader">Periodo</span>
            <span role="columnheader">Rango</span>
            <span role="columnheader">Estado</span>
            <span role="columnheader">Acciones</span>
          </div>
          {periods.map((period) => {
            const actions = payrollPeriodActions(period.status, user.permissions);
            const isBusy = busyAction?.startsWith(`${period.id}:`) ?? false;
            const pending = confirming?.id === period.id ? confirming.action : null;
            return (
            <div className="management-table__row" role="row" key={period.id}>
              <span role="cell"><strong>{period.name}</strong></span>
              <span role="cell">{period.startsOn} → {period.endsOn}</span>
              <span role="cell"><span className="status-pill">{payrollStatusLabel(period.status)}</span></span>
              <span role="cell" className="management-table__actions">
                <button
                  className="quiet-button"
                  type="button"
                  onClick={() => void inspectPeriod(period)}
                  disabled={loadingLinesId === period.id}
                >
                  {loadingLinesId === period.id ? 'Cargando…' : 'Ver líneas'}
                </button>
                {actions.compute && !pending && (
                  <button className="row-action" type="button" onClick={() => void runPeriodAction(period, 'compute')} disabled={isBusy}>
                    {busyAction === `${period.id}:compute` ? 'Calculando…' : 'Calcular'}
                  </button>
                )}
                {actions.lock && !pending && <button className="row-action row-action--danger" type="button" onClick={() => setConfirming({ id: period.id, action: 'lock' })} disabled={isBusy}>Bloquear</button>}
                {actions.close && !pending && <button className="row-action row-action--danger" type="button" onClick={() => setConfirming({ id: period.id, action: 'close' })} disabled={isBusy}>Cerrar</button>}
                {pending && (
                  <>
                    <button className="row-action row-action--danger" type="button" onClick={() => void runPeriodAction(period, pending)} disabled={isBusy}>
                      {isBusy ? '…' : pending === 'lock' ? 'Confirmar bloqueo' : 'Confirmar cierre'}
                    </button>
                    <button className="row-action" type="button" onClick={() => setConfirming(null)} disabled={isBusy}>Cancelar</button>
                  </>
                )}
                {allowExport && (
                  <button
                    className="primary-button primary-button--compact"
                    type="button"
                    onClick={() => void exportExcel(period)}
                    disabled={exportingId === period.id}
                  >
                    {exportingId === period.id ? 'Exportando…' : 'Exportar Excel (.xlsx)'}
                  </button>
                )}
              </span>
            </div>
            );
          })}
        </div>
      )}

      {selectedPeriod && (
        <div className="management-subpanel" aria-live="polite">
          <h3>Líneas calculadas · {selectedPeriod.name}</h3>
          {lines.length === 0 ? (
            <p className="empty-state">Este periodo no tiene líneas calculadas todavía.</p>
          ) : (
            <div className={`management-table${payrollPeriodActions(selectedPeriod.status, user.permissions).adjust ? ' metrics-six-col-table' : ''}`} role="table" aria-label={`Líneas de ${selectedPeriod.name}`}>
              <div className="management-table__head" role="row">
                <span role="columnheader">Operador</span>
                <span role="columnheader">Puntos</span>
                <span role="columnheader">Neto COP</span>
                <span role="columnheader">Cafetería COP</span>
                <span role="columnheader">Estado</span>
                {payrollPeriodActions(selectedPeriod.status, user.permissions).adjust && <span role="columnheader">Ajuste</span>}
              </div>
              {lines.map((line) => (
                <div className="management-table__row" role="row" key={line.id}>
                  <span role="cell">{operatorDisplayName(operatorNames, line.operatorId)}</span>
                  <span role="cell">{Number(line.pointsTotal).toFixed(2)}</span>
                  <span role="cell">{formatPayrollCop(line.netCop)}</span>
                  <span role="cell">{formatPayrollCop(line.cafeteriaDebitCop ?? '0')}</span>
                  <span role="cell">{line.status}</span>
                  {payrollPeriodActions(selectedPeriod.status, user.permissions).adjust && (
                    <span role="cell"><button className="row-action" type="button" onClick={() => setAdjustingLineId(line.id)} disabled={adjustingLineId === line.id}>Ajustar</button></span>
                  )}
                </div>
              ))}
            </div>
          )}
          {adjustingLineId && (() => {
            const line = lines.find((item) => item.id === adjustingLineId);
            return line ? (
              <PayrollAdjustmentForm
                lineId={line.id}
                operatorName={operatorDisplayName(operatorNames, line.operatorId)}
                onCancel={() => setAdjustingLineId(null)}
                onSaved={() => { setAdjustingLineId(null); setNotice('Ajuste registrado. Se suma a la línea en el archivo Excel del periodo.'); }}
              />
            ) : null;
          })()}
        </div>
      )}

      {allowConfigure && <OperatorCompensationPanel operators={operators} />}
    </section>
  );
}
