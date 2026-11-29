import { useCallback, useEffect, useMemo, useState } from 'react';
import { channelRecordSchema, crewRecordSchema, type ChannelRecord, type CrewRecord, type UserSummary } from '@agency-os/shared';
import { ApiError, apiClient } from '../../services/api-client';
import { canManage, errorMessage } from './management-view';
import { RocketChatChannelForm } from './RocketChatChannelForm';
import { allowedPurposes, buildChannelUpdatePayload, canCreateCrewless, canInspectDrift, channelPurposeLabel, channelTypeLabel, manageableCrews, summarizeDrift, type ChannelCreatePayload, type ChannelDriftReport, type ChannelEditValues } from './rocketchat-channels-view';

interface RocketChatChannelsProps {
  accessToken: string | null;
  user: UserSummary;
}

function failure(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : errorMessage(error, fallback);
}

export function RocketChatChannels({ accessToken, user }: RocketChatChannelsProps) {
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [crews, setCrews] = useState<CrewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; values: ChannelEditValues } | null>(null);
  const [confirmingDeactivateId, setConfirmingDeactivateId] = useState<string | null>(null);
  const [drift, setDrift] = useState<{ channel: ChannelRecord; report: ChannelDriftReport } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canEdit = canManage(user.permissions, 'chat.manage');
  const myCrews = useMemo(() => manageableCrews(crews, user.role, user.id), [crews, user.role, user.id]);
  const crewName = useMemo(() => new Map(crews.map((item) => [item.id, item.name])), [crews]);
  const isMine = (channel: ChannelRecord) => canCreateCrewless(user.role) || (channel.purpose === 'CREW' && myCrews.some((item) => item.id === channel.crewId));

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [rawChannels, rawCrews] = await Promise.all([apiClient.request<unknown>('/rocketchat/channels'), apiClient.request<unknown>('/crews')]);
      setChannels(channelRecordSchema.array().parse(rawChannels));
      setCrews(crewRecordSchema.array().parse(rawCrews));
    } catch (nextError) {
      setError(failure(nextError, 'No pudimos cargar los canales de Rocket.Chat.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (accessToken) void loadData();
  }, [accessToken, loadData]);

  function start() { setError(null); setNotice(null); }

  async function create(payload: ChannelCreatePayload): Promise<boolean> {
    start();
    setIsSaving(true);
    try {
      await apiClient.request('/rocketchat/channels', { method: 'POST', body: JSON.stringify(payload) });
      setNotice('Canal registrado.');
      await loadData();
      return true;
    } catch (nextError) {
      setError(failure(nextError, 'No pudimos registrar el canal.'));
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function patch(channel: ChannelRecord, body: object, success: string) {
    start();
    setBusyId(channel.id);
    try {
      await apiClient.request(`/rocketchat/channels/${channel.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      setNotice(success);
      setEditing(null);
      setConfirmingDeactivateId(null);
      if (drift?.channel.id === channel.id) setDrift(null);
      await loadData();
    } catch (nextError) {
      setError(failure(nextError, 'No pudimos actualizar el canal.'));
    } finally {
      setBusyId(null);
    }
  }

  function saveEdit(channel: ChannelRecord) {
    if (!editing) return;
    try {
      void patch(channel, buildChannelUpdatePayload(channel, editing.values, user.role), 'Canal actualizado.');
    } catch (nextError) {
      start();
      setError(errorMessage(nextError, 'Revisa los datos del canal.'));
    }
  }

  async function inspect(channel: ChannelRecord) {
    start();
    setBusyId(channel.id);
    try {
      const report = await apiClient.request<ChannelDriftReport>(`/rocketchat/channels/${channel.id}/drift`);
      setDrift({ channel, report });
    } catch (nextError) {
      setError(failure(nextError, 'No pudimos revisar la membresía del canal.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="management-schedule" aria-labelledby="rocketchat-channels-title">
      <div className="management-section-heading"><div><p className="panel-kicker">Comunicación interna</p><h2 id="rocketchat-channels-title">Canales de Rocket.Chat</h2><p>Salas de Rocket.Chat registradas en Agency OS para avisos, alertas y el bot.</p></div><button className="quiet-button" type="button" onClick={() => void loadData()} disabled={isLoading}>Actualizar <span aria-hidden="true">↻</span></button></div>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {isLoading && <p className="panel-state">Cargando canales…</p>}
      {!isLoading && <div className="management-schedule__grid">
        {canEdit ? <RocketChatChannelForm role={user.role} crews={myCrews} isSaving={isSaving} onSubmit={create} onInvalid={(message) => { start(); setError(message); }} /> : <p className="panel-state">Tu rol no puede registrar canales.</p>}

        <section className="panel" aria-label="Canales registrados">
          <header className="panel-header"><div><p className="panel-kicker">Activos</p><h3>Canales registrados</h3></div></header>
          {!channels.length && <p className="panel-state">Todavía no hay canales activos registrados.</p>}
          {channels.length > 0 && <div className="management-mini-list">{channels.map((item) => {
            const isEditing = editing?.id === item.id;
            const isConfirming = confirmingDeactivateId === item.id;
            const busy = busyId === item.id;
            return <div className="management-mini-row" key={item.id}>
              {isEditing && editing ? <span className="management-form__grid">
                <label><span>Nombre</span><input maxLength={160} value={editing.values.name} onChange={(event) => setEditing({ id: item.id, values: { ...editing.values, name: event.target.value } })} /></label>
                <label><span>Propósito</span><select value={editing.values.purpose} onChange={(event) => setEditing({ id: item.id, values: { ...editing.values, purpose: event.target.value as ChannelEditValues['purpose'] } })}>{allowedPurposes(user.role).map((value) => <option key={value} value={value}>{channelPurposeLabel(value)}</option>)}</select></label>
                <label><span>Cuadrilla</span><select value={editing.values.crewId} onChange={(event) => setEditing({ id: item.id, values: { ...editing.values, crewId: event.target.value } })}>{canCreateCrewless(user.role) && <option value="">Sin cuadrilla</option>}{myCrews.map((crew) => <option key={crew.id} value={crew.id}>{crew.name}</option>)}</select></label>
              </span> : <span><strong>{item.name} · {channelPurposeLabel(item.purpose)}</strong><small>{channelTypeLabel(item.type)} · {item.crewId ? crewName.get(item.crewId) ?? 'Cuadrilla' : 'Toda la agencia'} · Sala {item.rcRoomId}</small></span>}
              {canEdit && isMine(item) && <div className="management-actions">{isEditing
                ? <><button className="row-action" type="button" disabled={busy} onClick={() => saveEdit(item)}>{busy ? '…' : 'Guardar'}</button><button className="row-action" type="button" disabled={busy} onClick={() => setEditing(null)}>Cancelar</button></>
                : isConfirming
                  ? <><button className="row-action row-action--danger" type="button" disabled={busy} onClick={() => void patch(item, { isActive: false }, 'Canal desactivado.')}>{busy ? '…' : 'Confirmar desactivación'}</button><button className="row-action" type="button" disabled={busy} onClick={() => setConfirmingDeactivateId(null)}>Cancelar</button></>
                  : <>
                    <button className="row-action" type="button" disabled={busy} onClick={() => { setConfirmingDeactivateId(null); setEditing({ id: item.id, values: { crewId: item.crewId ?? '', name: item.name, purpose: item.purpose } }); }}>Editar</button>
                    {canInspectDrift(item) && <button className="row-action" type="button" disabled={busy} onClick={() => void inspect(item)}>Revisar membresía</button>}
                    <button className="row-action row-action--danger" type="button" disabled={busy} onClick={() => setConfirmingDeactivateId(item.id)}>Desactivar</button>
                  </>}</div>}
            </div>;
          })}</div>}
        </section>

        {drift && <section className="panel management-schedule__setup" aria-labelledby="rocketchat-drift-title" aria-live="polite">
          <header className="panel-header"><div><p className="panel-kicker">Solo lectura</p><h3 id="rocketchat-drift-title">Membresía de {drift.channel.name}</h3></div><button className="quiet-button" type="button" onClick={() => setDrift(null)}>Cerrar</button></header>
          <p className="management-form__hint">Esta revisión compara la cuadrilla con la sala y no corrige nada: los cambios de miembros se hacen en Rocket.Chat o en la cuadrilla.</p>
          <p className="panel-state">{summarizeDrift(drift.report)}</p>
          {drift.report.missingInRocketChat.length > 0 && <><h4>Faltan en la sala</h4><ul>{drift.report.missingInRocketChat.map((member) => <li key={member.userId}>{member.fullName}</li>)}</ul></>}
          {drift.report.unlinkedCrewMembers.length > 0 && <><h4>Sin cuenta de Rocket.Chat vinculada</h4><ul>{drift.report.unlinkedCrewMembers.map((member) => <li key={member.userId}>{member.fullName}</li>)}</ul></>}
          {drift.report.unexpectedInRocketChat.length > 0 && <><h4>Sobran en la sala</h4><ul>{drift.report.unexpectedInRocketChat.map((member) => <li key={member.rocketchatUserId}>{member.name ?? member.username ?? member.rocketchatUserId}</li>)}</ul></>}
        </section>}
      </div>}
    </section>
  );
}
