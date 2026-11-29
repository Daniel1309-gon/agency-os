import type { ChannelRecord, CrewRecord } from '@agency-os/shared';

export type ChannelType = ChannelRecord['type'];
export type ChannelPurpose = ChannelRecord['purpose'];

export const CHANNEL_TYPES: ReadonlyArray<{ value: ChannelType; label: string }> = [
  { value: 'CHANNEL', label: 'Canal público' },
  { value: 'GROUP', label: 'Grupo privado' },
  { value: 'DM', label: 'Mensaje directo' },
];

export const CHANNEL_PURPOSES: ReadonlyArray<{ value: ChannelPurpose; label: string }> = [
  { value: 'CREW', label: 'Cuadrilla' },
  { value: 'ALERTS', label: 'Alertas' },
  { value: 'GENERAL', label: 'General' },
  { value: 'BOT', label: 'Bot' },
];

const NAME_MAX = 160;

export function channelTypeLabel(type: ChannelType): string {
  return CHANNEL_TYPES.find((item) => item.value === type)?.label ?? type;
}

export function channelPurposeLabel(purpose: ChannelPurpose): string {
  return CHANNEL_PURPOSES.find((item) => item.value === purpose)?.label ?? purpose;
}

/** Mirrors CommunicationService.isGlobal: only global roles map crewless (agency-wide) channels. */
export function canCreateCrewless(role: string): boolean {
  return role === 'ADMIN' || role === 'DIRECTOR_OPERATIVO';
}

export function allowedPurposes(role: string): ChannelPurpose[] {
  return canCreateCrewless(role) ? CHANNEL_PURPOSES.map((item) => item.value) : ['CREW'];
}

export function manageableCrews(crews: CrewRecord[], role: string, userId: string): CrewRecord[] {
  const active = crews.filter((item) => item.isActive);
  return canCreateCrewless(role) ? active : active.filter((item) => item.coordinatorId === userId);
}

export interface ChannelFormValues {
  crewId: string;
  rcRoomId: string;
  name: string;
  type: ChannelType;
  purpose: ChannelPurpose;
}

export interface ChannelCreatePayload {
  crewId?: string;
  rcRoomId: string;
  name: string;
  type: ChannelType;
  purpose: ChannelPurpose;
}

function requiredText(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(message);
  if (trimmed.length > NAME_MAX) throw new Error(`Usa como máximo ${NAME_MAX} caracteres.`);
  return trimmed;
}

function assertScope(crewId: string, purpose: ChannelPurpose, role: string): void {
  if (canCreateCrewless(role)) return;
  if (!crewId) throw new Error('Elige una de tus cuadrillas: solo Administración y Dirección operativa registran canales sin cuadrilla.');
  if (purpose !== 'CREW') throw new Error('Como coordinador solo puedes registrar canales con propósito Cuadrilla.');
}

export function buildChannelCreatePayload(values: ChannelFormValues, role: string): ChannelCreatePayload {
  const rcRoomId = requiredText(values.rcRoomId, 'Indica el ID de sala de Rocket.Chat.');
  const name = requiredText(values.name, 'Indica un nombre para el canal.');
  assertScope(values.crewId, values.purpose, role);
  return { ...(values.crewId ? { crewId: values.crewId } : {}), rcRoomId, name, type: values.type, purpose: values.purpose };
}

export interface ChannelEditValues {
  crewId: string;
  name: string;
  purpose: ChannelPurpose;
}

export interface ChannelUpdatePayload {
  crewId?: string | null;
  name?: string;
  purpose?: ChannelPurpose;
  isActive?: boolean;
}

export function buildChannelUpdatePayload(existing: Pick<ChannelRecord, 'crewId' | 'name' | 'purpose'>, values: ChannelEditValues, role: string): ChannelUpdatePayload {
  const name = requiredText(values.name, 'Indica un nombre para el canal.');
  assertScope(values.crewId, values.purpose, role);
  const payload: ChannelUpdatePayload = {};
  const crewId = values.crewId || null;
  if (crewId !== existing.crewId) payload.crewId = crewId;
  if (name !== existing.name) payload.name = name;
  if (values.purpose !== existing.purpose) payload.purpose = values.purpose;
  if (Object.keys(payload).length === 0) throw new Error('No hay cambios que guardar.');
  return payload;
}

export function canInspectDrift(channel: Pick<ChannelRecord, 'crewId' | 'type'>): boolean {
  return Boolean(channel.crewId) && channel.type !== 'DM';
}

export interface ChannelDriftReport {
  inSyncCount: number;
  driftCount: number;
  missingInRocketChat: Array<{ userId: string; fullName: string; rocketchatUserId: string }>;
  unlinkedCrewMembers: Array<{ userId: string; fullName: string }>;
  unexpectedInRocketChat: Array<{ rocketchatUserId: string; username?: string | null; name?: string | null }>;
}

export function summarizeDrift(report: ChannelDriftReport): string {
  if (report.driftCount === 0) return `Sin diferencias: los ${report.inSyncCount} miembros coinciden.`;
  return `${report.driftCount} diferencias: ${report.missingInRocketChat.length} sin agregar en Rocket.Chat, ${report.unlinkedCrewMembers.length} sin cuenta de Rocket.Chat vinculada, ${report.unexpectedInRocketChat.length} sobrante en la sala. ${report.inSyncCount} miembros coinciden.`;
}
