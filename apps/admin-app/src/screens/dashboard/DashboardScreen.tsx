import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery } from '@tanstack/react-query';
import { CommonActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import {
  useAuthContext,
  useCompanyContext,
  hasCapability,
  getStoredActiveProjectId,
  setStoredActiveProjectId,
} from '@sitesync/shared';
import type { Capability } from '@sitesync/shared';
import {
  usersService,
  projectsService,
  timesheetsService,
  jobCompletionsService,
  materialListsService,
  vehiclesService,
  plantLogsService,
  plantHireUrgency,
  isActivePlantStatus,
  variationsService,
  ticketsService,
  trainingService,
  snagsService,
  snagOutstandingCount,
} from '@sitesync/shared';
import type { Vehicle } from '@sitesync/shared';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';
import { useVariationPushLink } from '../../navigation/useVariationPushLink';

type Nav = NativeStackNavigationProp<DashboardStackParamList, 'DashboardHome'>;

/** Home tiles that open without required params. Project works needs a project id. */
type AdminMenuRoute = {
  [K in keyof DashboardStackParamList]: undefined extends DashboardStackParamList[K] ? K : never;
}[keyof DashboardStackParamList];

function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <Text style={styles.nowInline}>Current time: {now.toLocaleTimeString()}</Text>;
}

function FleetPreview({ vehicle }: { vehicle: Vehicle }) {
  const driver = vehicle.assigned_user
    ? `${vehicle.assigned_user.first_name} ${vehicle.assigned_user.last_name}`.trim()
    : 'No driver';
  const detail = [vehicle.make, vehicle.model].filter(Boolean).join(' ');
  const signOff = !vehicle.assigned_user
    ? null
    : vehicle.responsibility_acknowledged
      ? 'Acknowledged'
      : 'Awaiting sign-off';
  return (
    <View>
      <View style={styles.liveJobRow}>
        <Ionicons name="car-outline" size={18} color="#4a026f" style={styles.liveJobIcon} />
        <Text style={styles.liveJobName} numberOfLines={1}>
          {vehicle.registration}
          {vehicle.nickname ? ` · ${vehicle.nickname}` : ''}
        </Text>
        {signOff ? (
          <View style={[styles.liveJobBadge, !vehicle.responsibility_acknowledged && styles.fleetBadgeWait]}>
            <Text style={styles.liveJobBadgeText}>{signOff}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.fleetDriver} numberOfLines={1}>
        Responsible driver: {driver}
        {detail ? ` · ${detail}` : ''}
      </Text>
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function DashboardScreen() {
  const { user } = useAuthContext();
  const { activeCompany, activeCompanyId } = useCompanyContext();
  const navigation = useNavigation<Nav>();
  useVariationPushLink();
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersService.getAll(),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: timesheets = [] } = useQuery({
    queryKey: ['timesheets'],
    queryFn: () => timesheetsService.getAll(),
  });
  const { data: jobs = [] } = useQuery({
    queryKey: ['job-completions'],
    queryFn: () => jobCompletionsService.getAll(),
  });
  const { data: submittedMaterialLists = [] } = useQuery({
    queryKey: ['material-lists', 'submitted-count', activeCompany?.id ?? 'none'],
    queryFn: () => materialListsService.list({ status: 'submitted' }),
  });
  const { data: plantLogs = [] } = useQuery({
    queryKey: ['plant-logs', 'home'],
    queryFn: () => plantLogsService.list(),
  });
  const { data: variations = [] } = useQuery({
    queryKey: ['variations', activeCompanyId],
    queryFn: () => variationsService.getAll(),
  });
  const { data: tickets = [] } = useQuery({
    queryKey: ['tickets'],
    queryFn: () => ticketsService.list(),
  });
  const { data: snagList } = useQuery({
    queryKey: ['snags', 'home', activeCompanyId],
    queryFn: () => snagsService.list(),
  });
  const openSnags = snagOutstandingCount(snagList?.summary ?? { open: 0, inProgress: 0 });
  const ticketsNeedingAttention = tickets.filter((t) => t.status !== 'valid').length;
  const canReviewTraining = user?.role === 'admin' || user?.role === 'supervisor' || user?.role === 'superadmin';
  const { data: trainingTeam } = useQuery({
    queryKey: ['training', 'team'],
    queryFn: () => trainingService.team(),
    enabled: canReviewTraining,
  });
  const readyToBook = trainingTeam?.summary.ready_to_book_count ?? 0;
  const visibleUsers = useMemo(() => users.filter((u) => u.role !== 'superadmin'), [users]);

  const isSupervisor = user?.role === 'supervisor';
  const supervisorProjects = useMemo(() => {
    if (!isSupervisor || !user?.id) return [];
    return projects.filter((p) => p.supervisor_id === user.id || p.assigned_staff_id === user.id || (p.assigned_staff_ids ?? []).includes(user.id));
  }, [isSupervisor, user?.id, projects]);

  useEffect(() => {
    if (!isSupervisor) {
      setActiveProjectId(null);
      void setStoredActiveProjectId(null);
      return;
    }
    if (supervisorProjects.length === 0) {
      setActiveProjectId(null);
      return;
    }
    void (async () => {
      const stored = await getStoredActiveProjectId();
      const valid = stored && supervisorProjects.some((p) => p.id === stored) ? stored : supervisorProjects[0].id;
      setActiveProjectId((prev) => (prev === valid ? prev : valid));
      await setStoredActiveProjectId(valid);
    })();
  }, [isSupervisor, supervisorProjects]);

  const selectedProject = useMemo(() => {
    if (!isSupervisor) return null;
    return supervisorProjects.find((p) => p.id === activeProjectId) ?? null;
  }, [isSupervisor, supervisorProjects, activeProjectId]);

  const scopedTimesheets = useMemo(() => {
    if (!isSupervisor || !selectedProject) return timesheets;
    return timesheets.filter((t) => t.project_id === selectedProject.id);
  }, [isSupervisor, selectedProject, timesheets]);
  const scopedJobs = useMemo(() => {
    if (!isSupervisor || !selectedProject) return jobs;
    return jobs.filter((j) => j.project_id === selectedProject.id);
  }, [isSupervisor, selectedProject, jobs]);
  const scopedUsersCount = useMemo(() => {
    if (!isSupervisor || !selectedProject) return visibleUsers.length;
    const ids = new Set<string>();
    if (selectedProject.supervisor_id) ids.add(selectedProject.supervisor_id);
    (selectedProject.assigned_staff_ids ?? []).forEach((id) => ids.add(id));
    if (selectedProject.assigned_staff_id) ids.add(selectedProject.assigned_staff_id);
    scopedTimesheets.forEach((t) => ids.add(t.user_id));
    return visibleUsers.filter((u) => ids.has(u.id)).length;
  }, [isSupervisor, selectedProject, scopedTimesheets, visibleUsers]);

  const openShifts = useMemo(
    () => scopedTimesheets.filter((t) => !t.sign_out_at).length,
    [scopedTimesheets]
  );
  const pendingJobs = useMemo(
    () => scopedJobs.filter((j) => j.status === 'pending').length,
    [scopedJobs]
  );
  const openByProject = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of timesheets) {
      if (entry.sign_out_at) continue;
      counts.set(entry.project_id, (counts.get(entry.project_id) ?? 0) + 1);
    }
    return counts;
  }, [timesheets]);
  const scopedVariations = useMemo(() => {
    if (!isSupervisor || !selectedProject) return variations;
    return variations.filter((item) => item.project_id === selectedProject.id);
  }, [isSupervisor, selectedProject, variations]);
  const submittedVariations = scopedVariations.filter((item) => item.status === 'submitted').length;
  const unbilledVariations = scopedVariations.filter(
    (item) => item.status !== 'invoiced' && item.status !== 'rejected'
  );
  const unbilledValue = unbilledVariations.reduce((sum, item) => sum + (item.estimated_value ?? 0), 0);

  const liveJobs = useMemo(
    () => projects.filter((p) => !p.completed && !p.archived && p.can_be_active),
    [projects]
  );
  const scopedPlant = useMemo(() => {
    const active = plantLogs.filter((log) => isActivePlantStatus(log.status));
    if (!isSupervisor || !selectedProject) return active;
    return active.filter((log) => log.project_id === selectedProject.id);
  }, [plantLogs, isSupervisor, selectedProject]);
  const pendingOffHire = scopedPlant.filter((log) => log.status === 'off_hire_requested').length;
  const overduePlant = scopedPlant.filter((log) => plantHireUrgency(log) === 'overdue').length;

  const canManageVehicles = hasCapability(user?.role, 'manage_vehicles');
  const { data: fleet = [] } = useQuery({
    queryKey: ['vehicles', activeCompany?.id ?? 'active'],
    queryFn: () => vehiclesService.list(),
    enabled: canManageVehicles && (user?.role !== 'superadmin' || Boolean(activeCompany?.id)),
  });

  const menuItems = useMemo(() => {
    const allMenu: {
      title: string;
      subtitle: string;
      icon: keyof typeof Ionicons.glyphMap;
      route: AdminMenuRoute;
      need?: Capability;
      badge?: number;
    }[] = [
      { title: 'Vehicles', subtitle: 'Vans & responsible drivers', icon: 'car-outline', route: 'Vehicles', need: 'manage_vehicles' },
      { title: 'Live tracking', subtitle: 'GPS and fuel cards', icon: 'navigate-outline', route: 'FleetLive', need: 'manage_vehicles' },
      { title: 'Governance', subtitle: 'Global platform overview', icon: 'globe-outline', route: 'Governance', need: 'cross_company' },
      { title: 'Users', subtitle: 'Team & roles', icon: 'people-outline', route: 'Users', need: 'manage_users' },
      { title: 'Projects', subtitle: 'Sites & jobs', icon: 'business-outline', route: 'Projects', need: 'manage_projects' },
      { title: 'Timesheets', subtitle: 'Attendance & hours', icon: 'time-outline', route: 'Timesheets' },
      { title: 'Job completions', subtitle: 'Approve work', icon: 'checkmark-done-outline', route: 'Jobs' },
      { title: 'Reports', subtitle: 'Attendance summaries', icon: 'bar-chart-outline', route: 'Reports', need: 'view_reports' },
      { title: 'Invoices', subtitle: 'Xero sales invoices', icon: 'receipt-outline', route: 'Invoices', need: 'manage_invoices' },
      { title: 'Incident reports', subtitle: 'Track and resolve incidents', icon: 'warning-outline', route: 'Incidents' },
      {
        title: 'Plant log',
        subtitle:
          pendingOffHire > 0
            ? `${pendingOffHire} off-hire to confirm`
            : overduePlant > 0
              ? `${overduePlant} overdue off-hire`
              : 'Kit on the jobs',
        icon: 'cube-outline',
        route: 'PlantLog',
        badge: pendingOffHire + overduePlant,
      },
      {
        title: 'Snags',
        subtitle: openSnags > 0 ? `${openSnags} still open` : 'Defects, fixes and sign-off',
        icon: 'alert-circle-outline',
        route: 'Snags',
        badge: openSnags,
      },
      {
        title: 'Tickets & Compliance',
        subtitle: 'CSCS, CPCS, licences',
        icon: 'card-outline',
        route: 'Tickets',
        badge: ticketsNeedingAttention,
      },
      {
        title: 'CSCS training',
        subtitle: readyToBook > 0 ? `${readyToBook} ready to book the test` : 'Revision progress and readiness',
        icon: 'school-outline',
        route: 'CscsTraining',
        badge: readyToBook,
      },
    ];
    return allMenu.filter((item) => {
      if (!item.need) return true;
      return hasCapability(user?.role, item.need);
    });
  }, [user?.role, pendingOffHire, overduePlant, ticketsNeedingAttention, openSnags, readyToBook]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.welcome}>Welcome, {user?.first_name || 'Admin'}</Text>
      <LiveClock />
      <Text style={styles.subtitle}>
        {isSupervisor
          ? selectedProject
            ? `Project view: ${selectedProject.name}`
            : 'Select a project to view project-specific dashboard data'
          : activeCompany
            ? `Overview for ${activeCompany.name}`
            : 'Overview for your organisation'}
      </Text>
      {isSupervisor ? (
        <View style={styles.scopeCard}>
          <Text style={styles.scopeTitle}>Current project</Text>
          <View style={styles.scopeChips}>
            {supervisorProjects.map((p) => {
              const active = p.id === selectedProject?.id;
              return (
                <Pressable
                  key={p.id}
                  style={[styles.scopeChip, active && styles.scopeChipOn]}
                  onPress={() => {
                    setActiveProjectId(p.id);
                    void setStoredActiveProjectId(p.id);
                  }}
                >
                  <Text style={[styles.scopeChipText, active && styles.scopeChipTextOn]}>{p.name}</Text>
                </Pressable>
              );
            })}
            {supervisorProjects.length === 0 ? (
              <Text style={styles.scopeEmpty}>No assigned projects yet.</Text>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.grid}>
        <StatCard label="Users" value={scopedUsersCount} />
        <StatCard label="Projects" value={isSupervisor ? supervisorProjects.length : projects.length} />
        <StatCard label="Open shifts" value={openShifts} />
        <StatCard label="Jobs pending" value={pendingJobs} />
      </View>

      <Text style={styles.sectionTitle}>Active plant</Text>
      <Pressable style={styles.plantOverview} onPress={() => navigation.navigate('PlantLog')}>
        <View style={styles.plantOverviewTop}>
          <Text style={styles.plantOverviewTitle}>{scopedPlant.length} on site or waiting off-hire</Text>
          {pendingOffHire > 0 ? (
            <View style={styles.plantBadge}>
              <Text style={styles.plantBadgeText}>{pendingOffHire} to confirm</Text>
            </View>
          ) : null}
          {overduePlant > 0 ? (
            <View style={[styles.plantBadge, styles.plantBadgeDanger]}>
              <Text style={styles.plantBadgeText}>{overduePlant} overdue</Text>
            </View>
          ) : null}
        </View>
        {scopedPlant.length === 0 ? (
          <Text style={styles.liveJobsEmpty}>No active plant logged.</Text>
        ) : (
          scopedPlant.slice(0, 4).map((log) => (
            <Text key={log.id} style={styles.plantLine} numberOfLines={1}>
              {log.name}
              {log.ownership === 'hired'
                ? ` · ${log.hire_responsible_user_name || log.responsible_user_name || 'no one'} responsible for hire`
                : ''}
              {log.project_name ? ` · ${log.project_name}` : ''}
              {log.status === 'off_hire_requested' ? ' · off-hire requested' : ''}
              {plantHireUrgency(log) === 'overdue' ? ' · overdue' : ''}
            </Text>
          ))
        )}
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.variationCard, pressed && styles.liveJobCardPressed]}
        onPress={() => navigation.getParent()?.navigate('Variations')}
      >
        <View style={styles.liveJobRow}>
          <Ionicons name="document-text-outline" size={20} color="#4a026f" style={styles.liveJobIcon} />
          <Text style={styles.variationTitle}>Variations</Text>
          {submittedVariations > 0 ? (
            <View style={styles.liveJobBadge}>
              <Text style={styles.liveJobBadgeText}>{submittedVariations} submitted</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.variationBody}>
          {submittedVariations === 0
            ? 'No extras are waiting on the office.'
            : `${submittedVariations} sign-off${submittedVariations === 1 ? '' : 's'} waiting to be priced.`}
          {unbilledVariations.length > 0
            ? ` ${unbilledVariations.length} still to invoice${
                unbilledValue > 0
                  ? ` · £${unbilledValue.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} estimated`
                  : ''
              }.`
            : ''}
        </Text>
        <Text style={styles.variationLink}>Open Variations</Text>
      </Pressable>
      <Pressable
        style={({ pressed }) => [styles.variationCard, pressed && styles.liveJobCardPressed]}
        onPress={() => navigation.navigate('Snags')}
      >
        <View style={styles.liveJobRow}>
          <Ionicons name="alert-circle-outline" size={20} color="#4a026f" style={styles.liveJobIcon} />
          <Text style={styles.variationTitle}>Snags</Text>
          {openSnags > 0 ? (
            <View style={styles.liveJobBadge}>
              <Text style={styles.liveJobBadgeText}>{openSnags} open</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.variationBody}>
          {openSnags === 0
            ? 'No open defects. Fixed snags can be signed off from the list.'
            : `${openSnags} snag${openSnags === 1 ? '' : 's'} still open across the jobs.`}
          {(snagList?.summary.fixed ?? 0) > 0 ? ` ${snagList?.summary.fixed} waiting to be signed off.` : ''}
        </Text>
        <Text style={styles.variationLink}>Open Snags</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Live Jobs</Text>
      {liveJobs.length === 0 ? (
        <Text style={styles.liveJobsEmpty}>No active jobs at the moment.</Text>
      ) : (
        <View style={styles.liveJobsList}>
          {liveJobs.map((p) => {
            const onSite = openByProject.get(p.id) ?? 0;
            return (
              <Pressable
                key={p.id}
                style={({ pressed }) => [styles.liveJobCard, pressed && styles.liveJobCardPressed]}
                onPress={() => navigation.navigate('Projects')}
              >
                <View style={styles.liveJobRow}>
                  <Ionicons name="construct-outline" size={18} color="#4a026f" style={styles.liveJobIcon} />
                  <Text style={styles.liveJobName} numberOfLines={1}>{p.name}</Text>
                  <View style={styles.liveJobBadge}>
                    <Ionicons name="person-outline" size={11} color="#fff" />
                    <Text style={styles.liveJobBadgeText}>{onSite} on site</Text>
                  </View>
                  {plantLogs.some((log) => log.project_id === p.id && isActivePlantStatus(log.status)) ? (
                    <Pressable
                      style={[styles.liveJobBadge, styles.liveJobPlantBadge]}
                      onPress={() => navigation.navigate('PlantLog', { projectId: p.id })}
                    >
                      <Text style={styles.liveJobBadgeText}>
                        {plantLogs.filter((log) => log.project_id === p.id && isActivePlantStatus(log.status)).length} plant
                      </Text>
                    </Pressable>
                  ) : null}
                  {(() => {
                    const openOnJob = (snagList?.snags ?? []).filter(
                      (snag) =>
                        snag.project_id === p.id && (snag.status === 'open' || snag.status === 'in_progress')
                    ).length;
                    if (openOnJob === 0) return null;
                    return (
                      <Pressable
                        style={styles.liveJobBadge}
                        onPress={() => navigation.navigate('Snags', { projectId: p.id })}
                      >
                        <Text style={styles.liveJobBadgeText}>{openOnJob} snags</Text>
                      </Pressable>
                    );
                  })()}
                </View>
                {p.address ? (
                  <View style={styles.liveJobAddressRow}>
                    <Ionicons name="location-outline" size={12} color="#8a7a9b" />
                    <Text style={styles.liveJobAddress} numberOfLines={1}>{p.address}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <Pressable
        style={({ pressed }) => [styles.materialBanner, pressed && styles.liveJobCardPressed]}
        onPress={() => navigation.dispatch(CommonActions.navigate({ name: 'Materials' }))}
      >
        <View style={styles.materialBannerText}>
          <Text style={styles.materialBannerTitle}>Material lists</Text>
          <Text style={styles.materialBannerSubtitle}>
            {submittedMaterialLists.length === 0
              ? 'Nothing waiting. New lists from site appear here live.'
              : `${submittedMaterialLists.length} submitted and waiting to be ordered`}
          </Text>
        </View>
        <View style={styles.materialCount}>
          <Text style={styles.materialCountText}>
            {submittedMaterialLists.length > 99 ? '99+' : submittedMaterialLists.length}
          </Text>
        </View>
      </Pressable>

      {canManageVehicles ? (
        <View style={styles.fleetSection}>
          <View style={styles.fleetHeader}>
            <Text style={styles.sectionTitle}>Vehicles</Text>
            <Pressable onPress={() => navigation.navigate('Vehicles')}>
              <Text style={styles.fleetLink}>Manage</Text>
            </Pressable>
          </View>
          {fleet.length === 0 ? (
            <Text style={styles.liveJobsEmpty}>No vans yet. Add one to log a responsible driver.</Text>
          ) : (
            fleet.slice(0, 4).map((vehicle) => (
              <Pressable
                key={vehicle.id}
                style={({ pressed }) => [styles.liveJobCard, pressed && styles.liveJobCardPressed]}
                onPress={() => navigation.navigate('Vehicles')}
              >
                <FleetPreview vehicle={vehicle} />
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Quick access</Text>
      <View style={styles.quickGrid}>
        {menuItems.map((item) => (
          <Pressable
            key={item.route}
            style={({ pressed }) => [styles.quickCardOuter, pressed && styles.quickCardPressed]}
            onPress={() => {
              (navigation.navigate as (screen: AdminMenuRoute) => void)(item.route);
            }}
          >
            <LinearGradient
              colors={['#e8ddfa', '#d4c4ec', '#c5b0e0']}
              locations={[0, 0.45, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.quickCardGradient}
            >
              <LinearGradient
                colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.08)', 'transparent']}
                locations={[0, 0.35, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 0.55 }}
                style={StyleSheet.absoluteFillObject}
                pointerEvents="none"
              />
              <View style={styles.quickIconOrb}>
                <Ionicons name={item.icon} size={28} color="#4a026f" />
              </View>
              {item.badge ? (
                <View style={styles.quickBadge}>
                  <Text style={styles.quickBadgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
                </View>
              ) : null}
              <Text style={styles.quickCardTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.quickCardSubtitle} numberOfLines={3}>
                {item.subtitle}
              </Text>
            </LinearGradient>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  welcome: { fontSize: 24, fontWeight: 'bold', color: '#4a026f', marginBottom: 4 },
  nowInline: { fontSize: 12, color: '#8a8096', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#707173', marginBottom: 16 },
  scopeCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 12,
    marginBottom: 16,
  },
  scopeTitle: { fontSize: 13, fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  scopeChips: { flexDirection: 'row', flexWrap: 'wrap' },
  scopeChip: {
    borderWidth: 1,
    borderColor: '#c6b4d3',
    borderRadius: 16,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  scopeChipOn: { borderColor: '#4a026f', backgroundColor: '#ede7f6' },
  scopeChipText: { color: '#5e4f6c', fontSize: 12, fontWeight: '600' },
  scopeChipTextOn: { color: '#4a026f' },
  scopeEmpty: { color: '#707173', fontSize: 13 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginBottom: 24,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
  },
  statCard: {
    width: '46%',
    marginBottom: 12,
    marginHorizontal: 6,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  statValue: { fontSize: 28, fontWeight: 'bold', color: '#4a026f', textAlign: 'center' },
  statLabel: { fontSize: 13, color: '#707173', marginTop: 4, textAlign: 'center' },
  materialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4a026f',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  materialBannerText: { flex: 1, paddingRight: 12 },
  materialBannerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  materialBannerSubtitle: { color: '#eadcf5', fontSize: 13, marginTop: 4, lineHeight: 18 },
  materialCount: {
    minWidth: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  materialCountText: { color: '#4a026f', fontWeight: '800', fontSize: 16 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4a026f',
    marginBottom: 12,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  quickCardOuter: {
    width: '48%',
    marginBottom: 12,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    ...Platform.select({
      web: { boxShadow: '0 6px 16px rgba(74, 2, 111, 0.18)' } as object,
      default: {
        shadowColor: '#4a026f',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.18,
        shadowRadius: 10,
        elevation: 6,
      },
    }),
  },
  quickCardPressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  quickCardGradient: {
    position: 'relative',
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 14,
    minHeight: 148,
    alignItems: 'center',
  },
  quickBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#b71c1c',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  quickBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  plantOverview: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e0f0',
    padding: 12,
    marginBottom: 24,
  },
  plantOverviewTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 },
  plantOverviewTitle: { fontSize: 14, fontWeight: '700', color: '#3d0a5c', marginRight: 8 },
  plantBadge: {
    backgroundColor: '#6a1b9a',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginBottom: 4,
  },
  plantBadgeDanger: { backgroundColor: '#b71c1c' },
  plantBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  plantLine: { fontSize: 13, color: '#5c5168', marginTop: 4 },
  liveJobPlantBadge: { backgroundColor: '#6a1b9a', marginLeft: 6 },
  quickIconOrb: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
  },
  quickCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3d0a5c',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  quickCardSubtitle: {
    fontSize: 11,
    color: '#5c4a6e',
    textAlign: 'center',
    lineHeight: 15,
  },
  variationCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0d4ee',
    padding: 14,
    marginBottom: 20,
  },
  variationTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: '#4a026f' },
  variationBody: { color: '#5c4a6e', fontSize: 13, lineHeight: 18, marginTop: 8 },
  variationLink: { color: '#4a026f', fontWeight: '700', marginTop: 8 },
  liveJobsEmpty: {
    color: '#8a8096',
    fontSize: 13,
    marginBottom: 24,
  },
  liveJobsList: {
    marginBottom: 24,
  },
  fleetSection: { marginBottom: 8 },
  fleetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fleetLink: { color: '#4a026f', fontWeight: '700', marginBottom: 12 },
  fleetDriver: { fontSize: 12, color: '#5c4a6e', marginTop: 4 },
  fleetBadgeWait: { backgroundColor: '#e65100' },
  liveJobCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e0f0',
    padding: 12,
    marginBottom: 8,
    ...Platform.select({
      web: { boxShadow: '0 2px 8px rgba(74, 2, 111, 0.08)' } as object,
      default: {
        shadowColor: '#4a026f',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
        elevation: 2,
      },
    }),
  },
  liveJobCardPressed: { opacity: 0.85 },
  liveJobRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liveJobIcon: { marginRight: 8 },
  liveJobName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#3d0a5c',
  },
  liveJobBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4a026f',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 3,
  },
  liveJobBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  liveJobAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
    gap: 3,
  },
  liveJobAddress: {
    fontSize: 12,
    color: '#8a7a9b',
    flex: 1,
  },
});
