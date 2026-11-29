import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import type { CrewRecord } from '@agency-os/shared';
import { CHANNEL_TYPES, allowedPurposes, buildChannelCreatePayload, canCreateCrewless, channelPurposeLabel, type ChannelCreatePayload, type ChannelFormValues } from './rocketchat-channels-view';

interface RocketChatChannelFormProps {
  role: string;
  crews: CrewRecord[];
  isSaving: boolean;
  onSubmit: (payload: ChannelCreatePayload) => Promise<boolean>;
  onInvalid: (message: string) => void;
}

export function RocketChatChannelForm({ role, crews, isSaving, onSubmit, onInvalid }: RocketChatChannelFormProps) {
  const purposes = allowedPurposes(role);
  const crewless = canCreateCrewless(role);
  const emptyForm: ChannelFormValues = { crewId: '', rcRoomId: '', name: '', type: 'GROUP', purpose: purposes[0] };
  const [form, setForm] = useState<ChannelFormValues>(emptyForm);

  function update<K extends keyof ChannelFormValues>(field: K, value: ChannelFormValues[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let payload: ChannelCreatePayload;
    try {
      payload = buildChannelCreatePayload(form, role);
    } catch (error) {
      onInvalid(error instanceof Error ? error.message : 'Revisa los datos del canal.');
      return;
    }
    if (await onSubmit(payload)) setForm(emptyForm);
  }

  return (
    <form className="panel management-form" onSubmit={(event) => void submit(event)}>
      <div className="management-form__heading"><div><span className="panel-kicker">Nuevo registro</span><strong>Registrar canal</strong></div></div>
      <p className="management-form__hint">La sala debe existir ya en Rocket.Chat. Agency OS solo la registra para enrutar avisos; no crea la sala ni cambia sus miembros.</p>
      <div className="management-form__grid">
        <label><span>ID de sala de Rocket.Chat</span><input required maxLength={160} value={form.rcRoomId} onChange={(event) => update('rcRoomId', event.target.value)} placeholder="Ej.: 6512ab34cd56ef7890" /></label>
        <label><span>Nombre</span><input required maxLength={160} value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label><span>Tipo de sala</span><select value={form.type} onChange={(event) => update('type', event.target.value as ChannelFormValues['type'])}>{CHANNEL_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label><span>Propósito</span><select value={form.purpose} onChange={(event) => update('purpose', event.target.value as ChannelFormValues['purpose'])}>{purposes.map((value) => <option key={value} value={value}>{channelPurposeLabel(value)}</option>)}</select></label>
        <label className="management-form__wide"><span>Cuadrilla</span><select required={!crewless} value={form.crewId} onChange={(event) => update('crewId', event.target.value)}>
          <option value="">{crewless ? 'Sin cuadrilla (canal de toda la agencia)' : 'Selecciona una de tus cuadrillas'}</option>
          {crews.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
      </div>
      <p className="management-form__hint">El ID de sala se copia desde Rocket.Chat (información de la sala o la API); no es el nombre visible.</p>
      <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Registrando…' : 'Registrar'} <Plus className="h-4 w-4" aria-hidden="true" /></button></div>
    </form>
  );
}
