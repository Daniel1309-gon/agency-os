import { useEffect, useRef, type ReactNode } from 'react';
import type { UserSummary } from '@agency-os/shared';
import { AppShell } from '../../components/AppShell/AppShell';
import { CafeteriaKds } from '../../components/CafeteriaKds/CafeteriaKds';
import { CafeteriaInventory } from '../../components/CafeteriaManagement/CafeteriaInventory';
import { CafeteriaSales } from '../../components/CafeteriaManagement/CafeteriaSales';
import { CafeteriaOverview } from '../../components/CafeteriaOverview/CafeteriaOverview';
import { ManagementOverview } from '../../components/ManagementOverview/ManagementOverview';
import { MetricCard } from '../../components/MetricCard/MetricCard';
import { OperatorCafeteriaPanel } from '../../components/OperatorCafeteriaPanel/OperatorCafeteriaPanel';
import { OperatorPayrollPanel } from '../../components/OperatorPayroll/OperatorPayrollPanel';
import { OperatorProfiles } from '../../components/OperatorProfiles/OperatorProfiles';
import { OperatorShiftPanel } from '../../components/OperatorShift/OperatorShiftPanel';
import { OperatorIcebreakersPanel } from '../../components/OperatorIcebreakers/OperatorIcebreakersPanel';
import { AssignmentManagement } from '../../components/OperationsManagement/AssignmentManagement';
import { CrewManagement } from '../../components/OperationsManagement/CrewManagement';
import { IcebreakerModeration } from '../../components/OperationsManagement/IcebreakerModeration';
import { PayrollManagement } from '../../components/OperationsManagement/PayrollManagement';
import { ProfileManagement } from '../../components/OperationsManagement/ProfileManagement';
import { RocketChatChannels } from '../../components/OperationsManagement/RocketChatChannels';
import { ScheduledMessagesPanel } from '../../components/OperationsManagement/ScheduledMessagesPanel';
import { ShiftManagement } from '../../components/OperationsManagement/ShiftManagement';
import { UserManagement } from '../../components/OperationsManagement/UserManagement';
import { AuditLogPanel } from '../../components/SecurityManagement/AuditLogPanel';
import { IpAllowlistPanel } from '../../components/SecurityManagement/IpAllowlistPanel';
import { OutboxPanel } from '../../components/SecurityManagement/OutboxPanel';
import { SecurityOverview } from '../../components/SecurityManagement/SecurityOverview';
import { TeamOverview } from '../../components/TeamOverview/TeamOverview';
import { useOperatorStatuses } from '../../components/TeamOverview/use-operator-statuses';
import { roleLabels, type RoleCode } from '../../types/roles';
import { getWorkspaceRoutes, resolveWorkspaceRoute, type WorkspaceRoute } from '../../navigation/workspace-navigation';

interface DashboardPageProps {
  user: UserSummary;
  accessToken: string | null;
  pathname: string;
  onNavigate: (path: string) => void;
  onReplace: (path: string) => void;
  onLogout: () => void;
}

interface WorkspaceContentProps {
  route: WorkspaceRoute;
  accessToken: string | null;
  user: UserSummary;
  onNavigate: (path: string) => void;
}

function CoordinatorTeamPage({ accessToken }: { accessToken: string | null }) {
  const { statuses, isLoading, isRealtime, error, refresh } = useOperatorStatuses(accessToken);
  const visibleCount = statuses.length;
  const connectedCount = statuses.filter((operator) => operator.status !== 'OFFLINE').length;
  const coveredCount = statuses.filter((operator) => operator.status === 'ONLINE' || operator.status === 'BREAK').length;
  const alertCount = statuses.filter((operator) => operator.status === 'ALERT').length;
  const coverage = visibleCount ? Math.round((coveredCount / visibleCount) * 100) : 0;
  const firstAlert = statuses.find((operator) => operator.status === 'ALERT');

  return <div className="coordinator-layout">
    <div className="metric-grid metric-grid--three">
      <MetricCard label="Cobertura actual" value={isLoading ? '—' : `${coverage}%`} detail={isLoading ? 'Calculando estados visibles' : `${coveredCount} de ${visibleCount} operadores activos`} accent="blue" direction={coverage >= 90 ? 'up' : coverage ? 'down' : 'steady'} />
      <MetricCard label="Equipo conectado" value={isLoading ? '—' : `${connectedCount} / ${visibleCount}`} detail={isRealtime ? 'Actualización en tiempo real' : 'Último snapshot disponible'} accent="navy" direction="steady" />
      <MetricCard label="Alertas pendientes" value={isLoading ? '—' : alertCount.toString().padStart(2, '0')} detail={alertCount ? 'Requieren seguimiento hoy' : 'Sin alertas activas'} accent="orange" direction={alertCount ? 'down' : 'steady'} />
    </div>
    <TeamOverview statuses={statuses} isLoading={isLoading} isRealtime={isRealtime} error={error} onRefresh={refresh} />
    <section className="coord-callout" aria-live="polite">
      <span className="coord-callout__mark" aria-hidden="true">{firstAlert ? '!' : '✓'}</span>
      <div>
        <strong>{firstAlert ? `Seguimiento prioritario · ${firstAlert.fullName}` : 'Operación estable'}</strong>
        <p>{firstAlert ? 'Revisa la alerta registrada antes de asignar el siguiente relevo.' : 'El semáforo no registra alertas activas en tu cuadrilla.'}</p>
      </div>
      <button className="row-action" type="button" onClick={() => void refresh()} disabled={isLoading}>{isLoading ? 'Actualizando…' : 'Actualizar'} <span aria-hidden="true">↻</span></button>
    </section>
  </div>;
}

function WorkspaceContent({ route, accessToken, user, onNavigate }: WorkspaceContentProps): ReactNode {
  switch (route.id) {
    case 'operatorProfiles': return <OperatorProfiles accessToken={accessToken} />;
    case 'operatorShift': return <OperatorShiftPanel accessToken={accessToken} />;
    case 'operatorIcebreakers': return <OperatorIcebreakersPanel accessToken={accessToken} />;
    case 'operatorCafeteria': return <OperatorCafeteriaPanel accessToken={accessToken} />;
    case 'operatorPayroll': return <OperatorPayrollPanel accessToken={accessToken} />;
    case 'team': return <CoordinatorTeamPage accessToken={accessToken} />;
    case 'users': return <UserManagement accessToken={accessToken} user={user} />;
    case 'profiles': return <ProfileManagement accessToken={accessToken} user={user} />;
    case 'assignments': return <AssignmentManagement accessToken={accessToken} user={user} onNavigate={onNavigate} />;
    case 'crews': return <CrewManagement accessToken={accessToken} user={user} />;
    case 'shifts': return <ShiftManagement accessToken={accessToken} user={user} />;
    case 'payroll': return <PayrollManagement accessToken={accessToken} user={user} />;
    case 'icebreakerReview': return <IcebreakerModeration accessToken={accessToken} user={user} />;
    case 'rocketchatChannels': return <RocketChatChannels accessToken={accessToken} user={user} />;
    case 'messages': return <ScheduledMessagesPanel accessToken={accessToken} user={user} />;
    case 'metrics': return <ManagementOverview accessToken={accessToken} user={user} />;
    case 'security': return <SecurityOverview accessToken={accessToken} user={user} />;
    case 'ipAllowlist': return <IpAllowlistPanel accessToken={accessToken} user={user} />;
    case 'outbox': return <OutboxPanel accessToken={accessToken} />;
    case 'audit': return <AuditLogPanel accessToken={accessToken} user={user} />;
    case 'cafeteriaOrders': return <CafeteriaKds accessToken={accessToken} />;
    case 'cafeteriaMenu': return <CafeteriaOverview accessToken={accessToken} />;
    case 'cafeteriaSales': return <CafeteriaSales accessToken={accessToken} />;
    case 'cafeteriaInventory': return <CafeteriaInventory accessToken={accessToken} />;
  }
}

export default function DashboardPage({ user, accessToken, pathname, onNavigate, onReplace, onLogout }: DashboardPageProps) {
  const role: RoleCode = user.role;
  const navigation = getWorkspaceRoutes(role, user.permissions);
  const activeRoute = resolveWorkspaceRoute(role, user.permissions, pathname);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (pathname !== activeRoute.path) onReplace(activeRoute.path);
  }, [activeRoute.path, onReplace, pathname]);

  useEffect(() => {
    titleRef.current?.focus();
  }, [activeRoute.path]);

  return (
    <AppShell role={role} user={user} navigation={navigation} activeRoute={activeRoute} showDate={activeRoute.showDate} onNavigate={onNavigate} onLogout={onLogout}>
      <div className={`dashboard-content${activeRoute.longPage ? ' dashboard-content--long' : ''}`}>
        <header className="dashboard-header">
          <div><p className="dashboard-eyebrow">{activeRoute.kicker} <span>/</span> {roleLabels[role]}</p><h1 ref={titleRef} tabIndex={-1}>{activeRoute.title}</h1><p>{activeRoute.description}</p></div>
        </header>
        <div className="workspace-page-content">
          <WorkspaceContent route={activeRoute} accessToken={accessToken} user={user} onNavigate={onNavigate} />
        </div>
      </div>
    </AppShell>
  );
}
