import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatPlantDate,
  isActivePlantStatus,
  plantDateInputToIso,
  plantDateInputValue,
  plantHireUrgency,
  plantLogsService,
  plantOwnershipLabel,
  plantStatusLabel,
  projectsService,
  useAuthContext,
  usersService,
} from '@sitesync/shared';
import type { PlantLog, PlantLogStatus, PlantLogWrite, PlantOwnership, User } from '@sitesync/shared';

type StatusFilter = 'active' | PlantLogStatus | 'all';

type FormState = {
  name: string;
  category: string;
  ownership: PlantOwnership;
  assetTag: string;
  quantity: string;
  supplierName: string;
  hireReference: string;
  dailyRate: string;
  expectedOffHire: string;
  responsibleUserId: string;
  notes: string;
  status: PlantLogStatus;
  projectId: string;
};

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'on_site', label: 'On site' },
  { id: 'off_hire_requested', label: 'Off-hire requested' },
  { id: 'off_hired', label: 'Off-hired' },
  { id: 'returned', label: 'Returned' },
  { id: 'all', label: 'All' },
];

function emptyForm(projectId = ''): FormState {
  return {
    name: '',
    category: '',
    ownership: 'hired',
    assetTag: '',
    quantity: '1',
    supplierName: '',
    hireReference: '',
    dailyRate: '',
    expectedOffHire: '',
    responsibleUserId: '',
    notes: '',
    status: 'on_site',
    projectId,
  };
}

function formFromLog(log: PlantLog): FormState {
  return {
    name: log.name,
    category: log.category ?? '',
    ownership: log.ownership,
    assetTag: log.asset_tag_or_serial ?? '',
    quantity: String(log.quantity),
    supplierName: log.supplier_name ?? '',
    hireReference: log.hire_reference ?? '',
    dailyRate: log.daily_rate != null ? String(log.daily_rate) : '',
    expectedOffHire: plantDateInputValue(log.expected_off_hire_at),
    responsibleUserId: log.responsible_user_id ?? '',
    notes: log.notes ?? '',
    status: log.status,
    projectId: log.project_id,
  };
}

function apiError(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
  if (typeof message === 'string' && message.trim()) return message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function toPayload(form: FormState): PlantLogWrite {
  if (!form.projectId) throw new Error('Choose the job');
  if (!form.name.trim()) throw new Error('Enter what the plant is, for example Whacker Plate');
  const quantity = Number(form.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Quantity must be a whole number of 1 or more');
  let dailyRate: number | null = null;
  if (form.dailyRate.trim()) {
    dailyRate = Number(form.dailyRate);
    if (!Number.isFinite(dailyRate) || dailyRate < 0) throw new Error('Daily rate must be a number');
  }
  if (form.ownership === 'hired' && !form.responsibleUserId) {
    throw new Error('Choose who is responsible for the hire');
  }
  const expectedRaw = form.expectedOffHire.trim();
  let expected: string | null = null;
  if (expectedRaw) {
    expected = plantDateInputToIso(expectedRaw);
    if (!expected) throw new Error('Expected off-hire must be a date like 2026-12-18');
  }
  return {
    project_id: form.projectId,
    name: form.name.trim(),
    category: form.category.trim() || null,
    ownership: form.ownership,
    asset_tag_or_serial: form.assetTag.trim() || null,
    quantity,
    supplier_name: form.supplierName.trim() || null,
    hire_reference: form.hireReference.trim() || null,
    daily_rate: dailyRate,
    expected_off_hire_at: expected,
    responsible_user_id: form.responsibleUserId || null,
    notes: form.notes.trim() || null,
    status: form.status,
  };
}

function personLabel(user: User): string {
  return `${user.first_name} ${user.last_name}`.trim();
}

export function PlantLogScreen() {
  const route = useRoute();
  const initialProjectId = (route.params as { projectId?: string } | undefined)?.projectId ?? '';
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const canDelete = user?.role === 'admin' || user?.role === 'superadmin';
  const canConfirm = user?.role === 'admin' || user?.role === 'supervisor' || user?.role === 'superadmin';

  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [ownershipFilter, setOwnershipFilter] = useState<PlantOwnership | ''>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm(initialProjectId));
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [offHireRef, setOffHireRef] = useState('');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users', 'plant-responsible'],
    queryFn: () => usersService.getAll({ active_only: true }),
  });
  const {
    data: logs = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['plant-logs', 'admin', projectFilter || 'all', ownershipFilter || 'all', statusFilter],
    queryFn: () =>
      plantLogsService.list({
        project_id: projectFilter || undefined,
        ownership: ownershipFilter || undefined,
        status: statusFilter !== 'active' && statusFilter !== 'all' ? statusFilter : undefined,
      }),
  });

  const visible = useMemo(() => {
    if (statusFilter === 'active') return logs.filter((log) => isActivePlantStatus(log.status));
    return logs;
  }, [logs, statusFilter]);

  const pending = visible.filter((log) => log.status === 'off_hire_requested').length;
  const overdue = visible.filter((log) => plantHireUrgency(log) === 'overdue').length;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = toPayload(form);
      if (!editingId) return plantLogsService.create(payload);
      const existing = logs.find((log) => log.id === editingId);
      const closing = form.status === 'off_hired' || form.status === 'returned';
      if (existing && closing && existing.status !== form.status) {
        throw new Error('Use Confirm off-hire so the responsible person is told. Status edits are for corrections.');
      }
      return plantLogsService.update(editingId, payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
      setForm(emptyForm(projectFilter));
      setEditingId(null);
      setFormOpen(false);
    },
    onError: (err) => Alert.alert('Could not save', apiError(err, 'Try again')),
  });

  const confirmMutation = useMutation({
    mutationFn: ({ id, reference }: { id: string; reference: string }) =>
      plantLogsService.confirmOffHire(id, reference),
    onSuccess: async (log) => {
      await queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
      setConfirmingId(null);
      setOffHireRef('');
      Alert.alert('Confirmed', `${log.name} is now ${plantStatusLabel(log.status).toLowerCase()}.`);
    },
    onError: (err) => Alert.alert('Could not confirm', apiError(err, 'Try again')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => plantLogsService.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
    },
    onError: (err) => Alert.alert('Could not delete', apiError(err, 'Try again')),
  });

  const patch = (partial: Partial<FormState>) => setForm((current) => ({ ...current, ...partial }));

  const openEdit = (log: PlantLog) => {
    setEditingId(log.id);
    setForm(formFromLog(log));
    setFormOpen(true);
    setConfirmingId(null);
  };

  const askDelete = (log: PlantLog) => {
    Alert.alert('Delete plant log', `Remove ${log.name} from the plant log?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(log.id) },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#4a026f" />}
    >
      <Text style={styles.title}>Plant log</Text>
      <Text style={styles.subtitle}>Active hired and owned plant, with off-hire requests waiting on the office.</Text>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{visible.length}</Text>
          <Text style={styles.summaryLabel}>Showing</Text>
        </View>
        <View style={[styles.summaryCard, pending > 0 && styles.summaryWarn]}>
          <Text style={styles.summaryValue}>{pending}</Text>
          <Text style={styles.summaryLabel}>Off-hire to confirm</Text>
        </View>
        <View style={[styles.summaryCard, overdue > 0 && styles.summaryDanger]}>
          <Text style={styles.summaryValue}>{overdue}</Text>
          <Text style={styles.summaryLabel}>Overdue off-hire</Text>
        </View>
      </View>

      <Text style={styles.label}>Job</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <TouchableOpacity
          style={[styles.chip, !projectFilter && styles.chipOn]}
          onPress={() => setProjectFilter('')}
        >
          <Text style={[styles.chipText, !projectFilter && styles.chipTextOn]}>All jobs</Text>
        </TouchableOpacity>
        {projects.map((project) => {
          const on = project.id === projectFilter;
          return (
            <TouchableOpacity key={project.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setProjectFilter(project.id)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {project.name}
                {project.job_number ? ` (${project.job_number})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Text style={styles.label}>Ownership</Text>
      <View style={styles.chips}>
        {(['', 'hired', 'owned'] as const).map((ownership) => {
          const on = ownershipFilter === ownership;
          return (
            <TouchableOpacity
              key={ownership || 'all'}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => setOwnershipFilter(ownership)}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {ownership ? plantOwnershipLabel(ownership) : 'All'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>Status</Text>
      <View style={styles.chips}>
        {STATUS_FILTERS.map((filter) => {
          const on = statusFilter === filter.id;
          return (
            <TouchableOpacity
              key={filter.id}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => setStatusFilter(filter.id)}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{filter.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => {
          setEditingId(null);
          setForm(emptyForm(projectFilter));
          setFormOpen(true);
        }}
      >
        <Text style={styles.primaryBtnText}>Add plant</Text>
      </TouchableOpacity>

      {formOpen ? (
        <View style={styles.form}>
          <Text style={styles.sectionTitle}>{editingId ? 'Edit plant' : 'Add plant to a job'}</Text>
          <Text style={styles.label}>Job</Text>
          <View style={styles.chips}>
            {projects.map((project) => {
              const on = form.projectId === project.id;
              return (
                <TouchableOpacity
                  key={project.id}
                  style={[styles.chip, on && styles.chipOn]}
                  onPress={() => patch({ projectId: project.id })}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{project.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput style={styles.input} placeholder="Name, e.g. Stihl Saw" placeholderTextColor="#897c98" value={form.name} onChangeText={(name) => patch({ name })} />
          <View style={styles.chips}>
            {(['hired', 'owned'] as PlantOwnership[]).map((ownership) => (
              <TouchableOpacity
                key={ownership}
                style={[styles.chip, form.ownership === ownership && styles.chipOn]}
                onPress={() => patch({ ownership })}
              >
                <Text style={[styles.chipText, form.ownership === ownership && styles.chipTextOn]}>
                  {plantOwnershipLabel(ownership)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={form.ownership === 'hired' ? styles.hireBox : undefined}>
            <Text style={form.ownership === 'hired' ? styles.hireBoxTitle : styles.label}>
              {form.ownership === 'hired' ? 'Responsible for hire' : 'Responsible person'}
            </Text>
            {form.ownership === 'hired' ? (
              <Text style={styles.hireBoxHint}>
                This person calls the supplier and gets the Friday reminder to check off-hire before the weekend.
              </Text>
            ) : null}
            <View style={styles.chips}>
              {form.ownership === 'hired' ? null : (
                <TouchableOpacity
                  style={[styles.chip, !form.responsibleUserId && styles.chipOn]}
                  onPress={() => patch({ responsibleUserId: '' })}
                >
                  <Text style={[styles.chipText, !form.responsibleUserId && styles.chipTextOn]}>Unassigned</Text>
                </TouchableOpacity>
              )}
              {users.map((person) => {
                const on = person.id === form.responsibleUserId;
                return (
                  <TouchableOpacity
                    key={person.id}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => patch({ responsibleUserId: person.id })}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{personLabel(person)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          {editingId ? (
            <View style={styles.chips}>
              {(['on_site', 'off_hire_requested', 'off_hired', 'returned'] as PlantLogStatus[]).map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[styles.chip, form.status === status && styles.chipOn]}
                  onPress={() => patch({ status })}
                >
                  <Text style={[styles.chipText, form.status === status && styles.chipTextOn]}>{plantStatusLabel(status)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          <TextInput style={styles.input} placeholder="Category" placeholderTextColor="#897c98" value={form.category} onChangeText={(category) => patch({ category })} />
          <TextInput style={styles.input} placeholder="Quantity" placeholderTextColor="#897c98" keyboardType="number-pad" value={form.quantity} onChangeText={(quantity) => patch({ quantity })} />
          <TextInput style={styles.input} placeholder="Asset tag or serial" placeholderTextColor="#897c98" value={form.assetTag} onChangeText={(assetTag) => patch({ assetTag })} />
          <TextInput style={styles.input} placeholder="Supplier" placeholderTextColor="#897c98" value={form.supplierName} onChangeText={(supplierName) => patch({ supplierName })} />
          <TextInput style={styles.input} placeholder="Hire reference" placeholderTextColor="#897c98" value={form.hireReference} onChangeText={(hireReference) => patch({ hireReference })} />
          <TextInput style={styles.input} placeholder="Daily rate" placeholderTextColor="#897c98" keyboardType="decimal-pad" value={form.dailyRate} onChangeText={(dailyRate) => patch({ dailyRate })} />
          <TextInput style={styles.input} placeholder="Expected off-hire YYYY-MM-DD" placeholderTextColor="#897c98" autoCapitalize="none" value={form.expectedOffHire} onChangeText={(expectedOffHire) => patch({ expectedOffHire })} />
          <TextInput style={[styles.input, styles.notes]} placeholder="Notes" placeholderTextColor="#897c98" value={form.notes} onChangeText={(notes) => patch({ notes })} multiline />
          <View style={styles.row}>
            <TouchableOpacity style={[styles.primaryBtn, saveMutation.isPending && styles.disabled]} onPress={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>{editingId ? 'Save changes' : 'Save plant log'}</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setFormOpen(false); setEditingId(null); }}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {isLoading ? <ActivityIndicator color="#4a026f" style={styles.loader} /> : null}
      {!isLoading && visible.length === 0 ? <Text style={styles.empty}>No plant matches these filters.</Text> : null}

      {visible.map((log) => {
        const urgency = plantHireUrgency(log);
        const openConfirm = isActivePlantStatus(log.status) && canConfirm;
        return (
          <View
            key={log.id}
            style={[
              styles.card,
              log.status === 'off_hire_requested' && styles.cardRequested,
              urgency === 'due_soon' && styles.cardDueSoon,
              urgency === 'overdue' && styles.cardOverdue,
            ]}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>
                {log.name}
                {log.quantity > 1 ? ` ×${log.quantity}` : ''}
              </Text>
              <View style={styles.badgeRow}>
                {log.status === 'off_hire_requested' ? <Text style={styles.badgeAlert}>Off-hire requested</Text> : null}
                {urgency === 'overdue' ? <Text style={styles.badgeDanger}>Overdue</Text> : null}
                {urgency === 'due_soon' ? <Text style={styles.badgeSoon}>Due soon</Text> : null}
                <Text style={styles.badge}>{plantOwnershipLabel(log.ownership)}</Text>
              </View>
            </View>
            <Text style={styles.meta}>
              {log.project_name ?? 'Job'}
              {log.job_number ? ` · ${log.job_number}` : ''}
              {' · '}
              {plantStatusLabel(log.status)}
            </Text>
            {log.ownership === 'hired' ? (
              <View style={styles.hireBanner}>
                <Text style={styles.hireBannerLabel}>Responsible for hire</Text>
                <Text style={styles.hireBannerName}>
                  {log.hire_responsible_user_name || log.responsible_user_name || 'Not set'}
                </Text>
              </View>
            ) : (
              <Text style={styles.meta}>
                {log.responsible_user_name ? `Responsible: ${log.responsible_user_name}` : 'No one named responsible'}
                {log.category ? ` · ${log.category}` : ''}
              </Text>
            )}
            {log.ownership === 'hired' && log.category ? <Text style={styles.meta}>{log.category}</Text> : null}
            {log.supplier_name || log.hire_reference ? (
              <Text style={styles.meta}>
                {[log.supplier_name, log.hire_reference ? `Hire ref ${log.hire_reference}` : null].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {log.daily_rate != null ? <Text style={styles.meta}>£{log.daily_rate.toFixed(2)} / day</Text> : null}
            <Text style={styles.meta}>On site {formatPlantDate(log.on_site_at)}</Text>
            {log.ownership === 'hired' ? (
              <Text style={[styles.meta, urgency === 'overdue' && styles.overdueText, urgency === 'due_soon' && styles.dueSoonText]}>
                Expected off-hire {formatPlantDate(log.expected_off_hire_at)}
              </Text>
            ) : null}
            {log.off_hire_reference ? <Text style={styles.meta}>Off-hire ref {log.off_hire_reference}</Text> : null}
            {log.notes ? <Text style={styles.notesText}>{log.notes}</Text> : null}

            {confirmingId === log.id ? (
              <View style={styles.confirmBox}>
                <TextInput
                  style={styles.input}
                  placeholder={log.ownership === 'hired' ? 'Supplier off-hire reference' : 'Return reference (optional)'}
                  placeholderTextColor="#897c98"
                  value={offHireRef}
                  onChangeText={setOffHireRef}
                />
                <TouchableOpacity
                  style={[styles.primaryBtn, confirmMutation.isPending && styles.disabled]}
                  disabled={confirmMutation.isPending}
                  onPress={() => confirmMutation.mutate({ id: log.id, reference: offHireRef })}
                >
                  <Text style={styles.primaryBtnText}>
                    {log.ownership === 'owned' ? 'Confirm returned' : 'Confirm off-hire'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.row}>
              {openConfirm ? (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    setConfirmingId(log.id);
                    setOffHireRef('');
                    setFormOpen(false);
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                  {log.ownership === 'owned' ? 'Confirm returned' : 'Confirm off-hire'}
                </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => openEdit(log)}>
                <Text style={styles.secondaryBtnText}>Edit</Text>
              </TouchableOpacity>
              {canDelete ? (
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => askDelete(log)}>
                  <Text style={[styles.secondaryBtnText, styles.deleteText]}>Delete</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 48 },
  title: { fontSize: 22, fontWeight: '700', color: '#4a026f' },
  subtitle: { fontSize: 13, color: '#707173', marginTop: 4, marginBottom: 12 },
  summaryRow: { flexDirection: 'row', marginBottom: 12 },
  summaryCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 10,
    marginRight: 8,
  },
  summaryWarn: { borderColor: '#ce93d8', backgroundColor: '#f8f0fc' },
  summaryDanger: { borderColor: '#e57373', backgroundColor: '#fff5f5' },
  summaryValue: { fontSize: 22, fontWeight: '700', color: '#4a026f', textAlign: 'center' },
  summaryLabel: { fontSize: 11, color: '#5c5168', textAlign: 'center', marginTop: 2 },
  label: { fontSize: 13, fontWeight: '700', color: '#4a026f', marginBottom: 6, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  chip: {
    borderWidth: 1,
    borderColor: '#c6b4d3',
    borderRadius: 16,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  chipOn: { borderColor: '#4a026f', backgroundColor: '#ede7f6' },
  chipText: { color: '#5e4f6c', fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#4a026f' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  primaryBtn: {
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#c6b4d3',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
  },
  secondaryBtnText: { color: '#4a026f', fontWeight: '700' },
  deleteText: { color: '#b71c1c' },
  disabled: { opacity: 0.6 },
  form: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 12,
    marginBottom: 16,
    marginTop: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#d5c7e2',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    backgroundColor: '#fff',
    color: '#2b1f39',
  },
  notes: { minHeight: 72, textAlignVertical: 'top' },
  loader: { marginVertical: 16 },
  empty: { color: '#707173', marginVertical: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 12,
    marginBottom: 10,
  },
  cardOverdue: { borderColor: '#e57373', backgroundColor: '#fff5f5' },
  cardDueSoon: { borderColor: '#ffb74d', backgroundColor: '#fff8ef' },
  cardRequested: { borderColor: '#ce93d8' },
  cardTop: { marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#3d0a5c', marginBottom: 6 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap' },
  badge: {
    backgroundColor: '#ede7f6',
    color: '#4a026f',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: '700',
    marginRight: 6,
    marginBottom: 4,
  },
  badgeAlert: {
    backgroundColor: '#6a1b9a',
    color: '#fff',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: '700',
    marginRight: 6,
    marginBottom: 4,
  },
  badgeDanger: {
    backgroundColor: '#b71c1c',
    color: '#fff',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: '700',
    marginRight: 6,
    marginBottom: 4,
  },
  badgeSoon: {
    backgroundColor: '#e65100',
    color: '#fff',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: '700',
    marginRight: 6,
    marginBottom: 4,
  },
  meta: { fontSize: 13, color: '#5c5168', marginTop: 4 },
  overdueText: { color: '#b71c1c', fontWeight: '700' },
  dueSoonText: { color: '#e65100', fontWeight: '700' },
  notesText: { fontSize: 12, color: '#707173', marginTop: 6 },
  confirmBox: { marginTop: 8 },
  hireBox: {
    backgroundColor: '#f3e9fb',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4a026f',
    padding: 10,
    marginBottom: 8,
  },
  hireBoxTitle: { fontSize: 15, fontWeight: '800', color: '#4a026f', marginBottom: 2 },
  hireBoxHint: { fontSize: 12, color: '#5c5168', marginBottom: 8 },
  hireBanner: {
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  hireBannerLabel: { color: '#e8ddfa', fontSize: 11, fontWeight: '700' },
  hireBannerName: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
});
