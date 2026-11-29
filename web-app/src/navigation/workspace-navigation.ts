import type { RoleCode } from '../types/roles';

export type WorkspacePageId =
  | 'operatorProfiles'
  | 'operatorShift'
  | 'operatorIcebreakers'
  | 'operatorCafeteria'
  | 'operatorPayroll'
  | 'team'
  | 'users'
  | 'profiles'
  | 'assignments'
  | 'crews'
  | 'shifts'
  | 'payroll'
  | 'icebreakerReview'
  | 'messages'
  | 'rocketchatChannels'
  | 'metrics'
  | 'security'
  | 'ipAllowlist'
  | 'outbox'
  | 'audit'
  | 'cafeteriaOrders'
  | 'cafeteriaMenu'
  | 'cafeteriaSales'
  | 'cafeteriaInventory';

export interface WorkspaceRoute {
  id: WorkspacePageId;
  path: string;
  label: string;
  group: 'Operación' | 'Control' | 'Punto';
  kicker: string;
  title: string;
  description: string;
  permission?: string;
  pending?: boolean;
  longPage?: boolean;
  showDate?: boolean;
}

const operatorRoutes: readonly WorkspaceRoute[] = [
  { id: 'operatorProfiles', path: '/app/perfiles', label: 'Mis perfiles', group: 'Operación', kicker: 'Operación personal', title: 'Mis perfiles asociados', description: 'Abre la cuenta asignada sin ver su contraseña.', permission: 'profiles.read' },
  { id: 'operatorShift', path: '/app/turno', label: 'Mi turno', group: 'Operación', kicker: 'Control de jornada', title: 'Mi turno', description: 'Consulta tu ventana activa y registra tus descansos.', permission: 'shifts.read', showDate: true },
  { id: 'operatorIcebreakers', path: '/app/icebreakers', label: 'Icebreakers', group: 'Operación', kicker: 'Validación de normas', title: 'Mis icebreakers', description: 'Redacta, evalúa y publica tus icebreakers según las normas de TalkyTimes.', longPage: true },
  { id: 'operatorPayroll', path: '/app/mi-nomina', label: 'Mi nómina', group: 'Operación', kicker: 'Puntos y pago', title: 'Mi nómina', description: 'Consulta tus puntos y tu pago estimado del periodo.', permission: 'payroll.read' },
  { id: 'operatorCafeteria', path: '/app/cafeteria', label: 'Cafetería', group: 'Punto', kicker: 'Pausa y consumo', title: 'Pide a cafetería', description: 'Elige tus productos, envía el pedido y sigue su estado.', showDate: true },
];

const icebreakerReviewRoute: WorkspaceRoute = {
  id: 'icebreakerReview',
  path: '/app/icebreakers-revision',
  label: 'Icebreakers',
  group: 'Control',
  kicker: 'Moderación y normas',
  title: 'Revisión de icebreakers',
  description: 'Revisa infracciones dentro de tu alcance y administra las reglas activas de TalkyTimes.',
  permission: 'icebreaker.review',
  longPage: true,
};

const rocketchatChannelsRoute: WorkspaceRoute = { id: 'rocketchatChannels', path: '/app/canales', label: 'Canales', group: 'Control', kicker: 'Comunicación interna', title: 'Canales de Rocket.Chat', description: 'Registra salas existentes de Rocket.Chat y revisa su membresía.', permission: 'chat.manage', longPage: true };

const coordinationRoutes: readonly WorkspaceRoute[] = [
  { id: 'team', path: '/app/equipo', label: 'Equipo', group: 'Operación', kicker: 'Vista de coordinación', title: 'Tu equipo, en movimiento.', description: 'Supervisa cobertura, estados y alertas de tu cuadrilla.', permission: 'operators.monitor', showDate: true },
  { id: 'metrics', path: '/app/metricas', label: 'Métricas', group: 'Operación', kicker: 'Rendimiento de cuadrilla', title: 'Métricas por perfil', description: 'Consulta la actividad y el ranking de los perfiles asignados a tu cuadrilla.', permission: 'metrics.audit', showDate: true, longPage: true },
  { id: 'users', path: '/app/usuarios', label: 'Usuarios', group: 'Operación', kicker: 'Acceso y equipo', title: 'Usuarios y roles', description: 'Consulta las personas y los roles dentro de tu alcance.', permission: 'users.read' },
  { id: 'profiles', path: '/app/perfiles', label: 'Perfiles', group: 'Operación', kicker: 'Catálogo TalkyTimes', title: 'Perfiles TalkyTimes', description: 'Administra metadatos y vínculos nativos de Chrome.', permission: 'profiles.read', longPage: true },
  { id: 'assignments', path: '/app/asignaciones', label: 'Asignaciones', group: 'Operación', kicker: 'Operación por ventanas', title: 'Asignaciones y relevos', description: 'Programa el tramo real de cada operador y prepara relevos.', permission: 'profiles.read', longPage: true },
  { id: 'crews', path: '/app/cuadrillas', label: 'Cuadrillas', group: 'Operación', kicker: 'Agrupación de operadores', title: 'Cuadrillas', description: 'Agrupa operadores, define su coordinador y administra la vigencia de cada miembro.', permission: 'crews.read' },
  { id: 'shifts', path: '/app/turnos', label: 'Turnos', group: 'Operación', kicker: 'Cobertura operativa', title: 'Turnos y overrides', description: 'Programa jornadas y excepciones horarias con trazabilidad.', permission: 'shifts.read', longPage: true },
  icebreakerReviewRoute,
  { id: 'messages', path: '/app/mensajes', label: 'Mensajes', group: 'Control', kicker: 'Comunicación interna', title: 'Mensajes programados', description: 'Programa avisos puntuales o recurrentes entregados por Rocket.Chat.', permission: 'chat.manage', longPage: true },
  rocketchatChannelsRoute,
  { id: 'audit', path: '/app/auditoria', label: 'Auditoría', group: 'Control', kicker: 'Trazabilidad · solo lectura', title: 'Panel de auditoría', description: 'Revisa acciones operativas con filtros y contexto sanitizado.', permission: 'audit.read', longPage: true },
];

/** Shared by the kitchen and by management: supervising sales and the catalogue needs cafeteria.manage, not the live KDS. */
const cafeteriaSalesRoute: WorkspaceRoute = { id: 'cafeteriaSales', path: '/app/ventas', label: 'Ventas', group: 'Punto', kicker: 'Cierre y trazabilidad', title: 'Ventas de cafetería', description: 'Consulta el historial de pedidos y el cierre diario de ventas en hora de Bogotá.', permission: 'cafeteria.manage', showDate: true, longPage: true };
const cafeteriaInventoryRoute: WorkspaceRoute = { id: 'cafeteriaInventory', path: '/app/inventario', label: 'Inventario', group: 'Punto', kicker: 'Catálogo de productos', title: 'Inventario y disponibilidad', description: 'Administra productos, precios, tiempos de retiro y disponibilidad en el menú.', permission: 'cafeteria.manage', longPage: true };

const managementRoutes: readonly WorkspaceRoute[] = [
  { id: 'metrics', path: '/app/metricas', label: 'Métricas', group: 'Operación', kicker: 'Dirección operativa', title: 'La operación de un vistazo.', description: 'Consulta las señales que orientan las decisiones del día.', permission: 'metrics.audit', showDate: true, longPage: true },
  { id: 'users', path: '/app/usuarios', label: 'Usuarios', group: 'Operación', kicker: 'Acceso y equipo', title: 'Usuarios y roles', description: 'Administra los accesos y roles de Agency OS.', permission: 'users.read' },
  { id: 'profiles', path: '/app/perfiles', label: 'Perfiles', group: 'Operación', kicker: 'Catálogo TalkyTimes', title: 'Perfiles TalkyTimes', description: 'Administra metadatos y vínculos nativos de Chrome.', permission: 'profiles.read' },
  { id: 'assignments', path: '/app/asignaciones', label: 'Asignaciones', group: 'Operación', kicker: 'Operación por ventanas', title: 'Asignaciones y relevos', description: 'Programa el tramo real de cada operador y prepara relevos.', permission: 'profiles.read' },
  { id: 'crews', path: '/app/cuadrillas', label: 'Cuadrillas', group: 'Operación', kicker: 'Agrupación de operadores', title: 'Cuadrillas', description: 'Agrupa operadores, define su coordinador y administra la vigencia de cada miembro.', permission: 'crews.read' },
  { id: 'shifts', path: '/app/turnos', label: 'Turnos', group: 'Operación', kicker: 'Cobertura operativa', title: 'Turnos y overrides', description: 'Programa jornadas y excepciones horarias con trazabilidad.', permission: 'shifts.read' },
  { id: 'payroll', path: '/app/nomina', label: 'Nómina', group: 'Operación', kicker: 'Liquidación y exportación', title: 'Periodos de nómina', description: 'Administra periodos, ajustes, compensaciones por operador y descarga el archivo Excel oficial.', permission: 'payroll.read', longPage: true },
  cafeteriaSalesRoute,
  cafeteriaInventoryRoute,
  icebreakerReviewRoute,
  { id: 'messages', path: '/app/mensajes', label: 'Mensajes', group: 'Control', kicker: 'Comunicación interna', title: 'Mensajes programados', description: 'Programa avisos puntuales o recurrentes entregados por Rocket.Chat.', permission: 'chat.manage', longPage: true },
  rocketchatChannelsRoute,
  { id: 'audit', path: '/app/auditoria', label: 'Auditoría', group: 'Control', kicker: 'Trazabilidad · solo lectura', title: 'Panel de auditoría', description: 'Revisa acciones operativas con filtros y contexto sanitizado.', permission: 'audit.read' },
];

const adminSecurityRoutes: readonly WorkspaceRoute[] = [
  { id: 'security', path: '/app/seguridad', label: 'Seguridad', group: 'Control', kicker: 'Perímetro y estaciones', title: 'Estado de seguridad', description: 'Comprueba la salud de servicios, registra estaciones y administra certificados mTLS.', permission: 'devices.manage', longPage: true },
  { id: 'ipAllowlist', path: '/app/acceso-ip', label: 'Acceso por IP', group: 'Control', kicker: 'Perímetro de acceso', title: 'Allowlist IP', description: 'Administra las redes autorizadas para entrar a Agency OS.', permission: 'security.manage', longPage: true },
  { id: 'outbox', path: '/app/entregas', label: 'Entregas', group: 'Control', kicker: 'Outbox · Rocket.Chat', title: 'Cola de entregas', description: 'Revisa las entregas pendientes o fallidas y reintenta las que murieron.', permission: 'outbox.manage', longPage: true },
];

const adminRoutes: readonly WorkspaceRoute[] = [
  ...managementRoutes.filter((route) => route.id !== 'audit'),
  ...adminSecurityRoutes,
  ...managementRoutes.filter((route) => route.id === 'audit'),
];

const cafeteriaRoutes: readonly WorkspaceRoute[] = [
  { id: 'cafeteriaOrders', path: '/app/pedidos', label: 'Pedidos', group: 'Punto', kicker: 'Operación en tiempo real', title: 'Pedidos de hoy', description: 'Mueve cada pedido por su estado hasta la entrega.', permission: 'cafeteria.manage', showDate: true },
  { id: 'cafeteriaMenu', path: '/app/menu', label: 'Menú', group: 'Punto', kicker: 'Disponibilidad · hoy', title: 'Menú de hoy', description: 'Consulta los productos publicados y sus tiempos de preparación.', permission: 'cafeteria.manage', showDate: true },
  cafeteriaSalesRoute,
  cafeteriaInventoryRoute,
];

const routesByRole: Record<RoleCode, readonly WorkspaceRoute[]> = {
  OPERADOR: operatorRoutes,
  COORDINADOR: coordinationRoutes,
  CAFETERIA: cafeteriaRoutes,
  DIRECTOR_OPERATIVO: managementRoutes,
  ADMIN: adminRoutes,
};

function hasAccess(route: WorkspaceRoute, permissions: readonly string[]): boolean {
  return !route.permission || permissions.includes('*') || permissions.includes(route.permission);
}

export function getWorkspaceRoutes(role: RoleCode, permissions: readonly string[]): WorkspaceRoute[] {
  return routesByRole[role].filter((route) => hasAccess(route, permissions));
}

export function defaultWorkspaceRoute(role: RoleCode, permissions: readonly string[]): WorkspaceRoute {
  return getWorkspaceRoutes(role, permissions)[0] ?? routesByRole[role][0];
}

export function resolveWorkspaceRoute(role: RoleCode, permissions: readonly string[], pathname: string): WorkspaceRoute {
  return getWorkspaceRoutes(role, permissions).find((route) => route.path === pathname) ?? defaultWorkspaceRoute(role, permissions);
}

/** Agrupa conservando el orden de declaración, que es el orden del navbar. */
export function groupWorkspaceRoutes(navigation: readonly WorkspaceRoute[]): Array<[string, WorkspaceRoute[]]> {
  const groups = new Map<string, WorkspaceRoute[]>();
  for (const route of navigation) groups.set(route.group, [...(groups.get(route.group) ?? []), route]);
  return [...groups.entries()];
}

/** Clic primario sin modificadores: el resto se deja al navegador (pestaña nueva, etc.). */
export interface PlainClickEvent {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function isPlainLeftClick(event: PlainClickEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
