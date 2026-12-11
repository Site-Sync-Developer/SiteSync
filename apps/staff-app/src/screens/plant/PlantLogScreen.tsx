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
  plantDateInputToIso,
  plantDateInputValue,
  plantHireUrgency,
  plantLogsService,
  plantOwnershipLabel,
  plantStatusLabel,
  projectsService,
  usersService,
  formatPlantDate,
  isActivePlantStatus,
} from '@sitesync/shared';
import type { PlantLog, PlantLogWrite, PlantOwnership, User } from '@sitesync/shared';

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
};

function emptyForm(): FormState {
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
  };
}

function apiError(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
  if (typeof message === 'string' && message.trim()) return message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function toPayload(form: FormState, projectId: string, editing: boolean): PlantLogWrite {
  if (!form.name.trim()) throw new Error('Enter what the plant is, for example 1.5t Mini Digger');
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
  const payload: PlantLogWrite = {
    project_id: projectId,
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
  };
  if (!editing) {
    if (!payload.category) delete payload.category;
    if (!payload.asset_tag_or_serial) delete payload.asset_tag_or_serial;
    if (!payload.supplier_name) delete payload.supplier_name;
    if (!payload.hire_reference) delete payload.hire_reference;
    if (payload.daily_rate == null) delete payload.daily_rate;
    if (!payload.expected_off_hire_at) delete payload.expected_off_hire_at;
    if (!payload.responsible_user_id) delete payload.responsible_user_id;
    if (!payload.notes) delete payload.notes;
  }
  return payload;
}

function personLabel(user: User): string {
  return `${user.first_name} ${user.last_name}`.trim();
}

export function PlantLogScreen() {
  const route = useRoute();
  const initialProjectId = (route.params as { projectId?: string } | undefined)?.projectId;
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string | undefined>(initialProjectId);
  const [showAll, setShowAll] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);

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
    queryKey: ['plant-logs', projectId ?? 'all'],
    queryFn: () => plantLogsService.list(projectId ? { project_id: projectId } : undefined),
  });

  const visible = useMemo(
    () => (showAll ? logs : logs.filter((log) => isActivePlantStatus(log.status))),
    [logs, showAll]
  );
  const selectedProject = projects.find((project) => project.id === projectId);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error('Choose the job this plant is on');
      const payload = toPayload(form, projectId, Boolean(editingId));
      if (editingId) return plantLogsService.update(editingId, payload);
      return plantLogsService.create(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
      setForm(emptyForm());
      setEditingId(null);
      setFormOpen(false);
      Alert.alert('Saved', editingId ? 'Plant log updated.' : 'Plant logged on this job.');
    },
    onError: (err) => Alert.alert('Could not save', apiError(err, 'Try again')),
  });

  const requestMutation = useMutation({
    mutationFn: (id: string) => plantLogsService.requestOffHire(id),
    onSuccess: async (log) => {
      await queryClient.invalidateQueries({ queryKey: ['plant-logs'] });
      Alert.alert(
        'Office notified',
        `${log.name} is marked off-hire requested. The office has been asked to call it off hire now.`
      );
    },
    onError: (err) => Alert.alert('Could not request off-hire', apiError(err, 'Try again')),
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormOpen(true);
  };

  const openEdit = (log: PlantLog) => {
    setProjectId(log.project_id);
    setEditingId(log.id);
    setForm(formFromLog(log));
    setFormOpen(true);
  };

  const patch = (partial: Partial<FormState>) => setForm((current) => ({ ...current, ...partial }));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#4a026f" />}
    >
      <Text style={styles.title}>Plant log</Text>
      <Text style={styles.subtitle}>
        {selectedProject
          ? `Kit on ${selectedProject.name}${selectedProject.job_number ? ` · ${selectedProject.job_number}` : ''}`
          : 'Owned and hired plant on your jobs. Call hired kit off before the extra days start.'}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <TouchableOpacity
          style={[styles.chip, !projectId && styles.chipOn]}
          onPress={() => setProjectId(undefined)}
        >
          <Text style={[styles.chipText, !projectId && styles.chipTextOn]}>All my jobs</Text>
        </TouchableOpacity>
        {projects.map((project) => {
          const on = project.id === projectId;
          return (
            <TouchableOpacity
              key={project.id}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => setProjectId(project.id)}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{project.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.row}>
        <TouchableOpacity style={styles.primaryBtn} onPress={openCreate}>
          <Text style={styles.primaryBtnText}>Log plant</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => setShowAll((value) => !value)}>
          <Text style={styles.secondaryBtnText}>{showAll ? 'Active only' : 'Show off-hired'}</Text>
        </TouchableOpacity>
      </View>

      {formOpen ? (
        <View style={styles.form}>
          <Text style={styles.sectionTitle}>{editingId ? 'Edit plant' : 'Log plant onto this job'}</Text>
          {!projectId ? <Text style={styles.hint}>Choose a job above before saving.</Text> : null}
          <TextInput
            style={styles.input}
            placeholder="Name, e.g. 1.5t Mini Digger"
            placeholderTextColor="#897c98"
            value={form.name}
            onChangeText={(name) => patch({ name })}
          />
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
              {users.map((user) => {
                const on = user.id === form.responsibleUserId;
                return (
                  <TouchableOpacity
                    key={user.id}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() => patch({ responsibleUserId: user.id })}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{personLabel(user)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <TextInput
            style={styles.input}
            placeholder="Category (optional)"
            placeholderTextColor="#897c98"
            value={form.category}
            onChangeText={(category) => patch({ category })}
          />
          <TextInput
            style={styles.input}
            placeholder="Quantity"
            placeholderTextColor="#897c98"
            keyboardType="number-pad"
            value={form.quantity}
            onChangeText={(quantity) => patch({ quantity })}
          />
          <TextInput
            style={styles.input}
            placeholder="Asset tag or serial (optional)"
            placeholderTextColor="#897c98"
            value={form.assetTag}
            onChangeText={(assetTag) => patch({ assetTag })}
          />
          <TextInput
            style={styles.input}
            placeholder="Supplier (hired plant)"
            placeholderTextColor="#897c98"
            value={form.supplierName}
            onChangeText={(supplierName) => patch({ supplierName })}
          />
          <TextInput
            style={styles.input}
            placeholder="Hire reference"
            placeholderTextColor="#897c98"
            value={form.hireReference}
            onChangeText={(hireReference) => patch({ hireReference })}
          />
          <TextInput
            style={styles.input}
            placeholder="Daily rate"
            placeholderTextColor="#897c98"
            keyboardType="decimal-pad"
            value={form.dailyRate}
            onChangeText={(dailyRate) => patch({ dailyRate })}
          />
          <TextInput
            style={styles.input}
            placeholder="Expected off-hire YYYY-MM-DD"
            placeholderTextColor="#897c98"
            autoCapitalize="none"
            value={form.expectedOffHire}
            onChangeText={(expectedOffHire) => patch({ expectedOffHire })}
          />
          <TextInput
            style={[styles.input, styles.notes]}
            placeholder="Notes"
            placeholderTextColor="#897c98"
            value={form.notes}
            onChangeText={(notes) => patch({ notes })}
            multiline
          />
          <TouchableOpacity
            style={[styles.primaryBtn, saveMutation.isPending && styles.disabled]}
            onPress={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>{editingId ? 'Save changes' : 'Save plant log'}</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => {
              setFormOpen(false);
              setEditingId(null);
            }}
          >
            <Text style={styles.secondaryBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {isLoading ? <ActivityIndicator color="#4a026f" style={styles.loader} /> : null}
      {!isLoading && visible.length === 0 ? (
        <Text style={styles.empty}>No plant logged{projectId ? ' on this job' : ''} yet.</Text>
      ) : null}

      {visible.map((log) => {
        const urgency = plantHireUrgency(log);
        const canRequest = log.ownership === 'hired' && isActivePlantStatus(log.status);
        return (
          <View
            key={log.id}
            style={[
              styles.card,
              urgency === 'overdue' && styles.cardOverdue,
              urgency === 'due_soon' && styles.cardDueSoon,
            ]}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>
                {log.name}
                {log.quantity > 1 ? ` ×${log.quantity}` : ''}
              </Text>
              <Text style={styles.badge}>{plantOwnershipLabel(log.ownership)}</Text>
            </View>
            {!projectId && log.project_name ? (
              <Text style={styles.meta}>
                {log.project_name}
                {log.job_number ? ` · ${log.job_number}` : ''}
              </Text>
            ) : null}
            <Text style={styles.meta}>
              {plantStatusLabel(log.status)}
              {log.category ? ` · ${log.category}` : ''}
            </Text>
            {log.ownership === 'hired' ? (
              <View style={styles.hireBanner}>
                <Text style={styles.hireBannerLabel}>Responsible for hire</Text>
                <Text style={styles.hireBannerName}>
                  {log.hire_responsible_user_name || log.responsible_user_name || 'Not set'}
                </Text>
              </View>
            ) : log.responsible_user_name ? (
              <Text style={styles.meta}>Responsible: {log.responsible_user_name}</Text>
            ) : null}
            {log.supplier_name || log.hire_reference ? (
              <Text style={styles.meta}>
                {[log.supplier_name, log.hire_reference ? `Ref ${log.hire_reference}` : null].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {log.daily_rate != null ? <Text style={styles.meta}>£{log.daily_rate.toFixed(2)} / day</Text> : null}
            <Text style={styles.meta}>On site {formatPlantDate(log.on_site_at)}</Text>
            {log.ownership === 'hired' ? (
              <Text
                style={[
                  styles.meta,
                  urgency === 'overdue' && styles.overdueText,
                  urgency === 'due_soon' && styles.dueSoonText,
                ]}
              >
                Expected off-hire {formatPlantDate(log.expected_off_hire_at)}
                {urgency === 'overdue' ? ' · OVERDUE' : ''}
                {urgency === 'due_soon' ? ' · DUE SOON' : ''}
              </Text>
            ) : null}
            {log.notes ? <Text style={styles.notesText}>{log.notes}</Text> : null}
            <View style={styles.row}>
              {canRequest ? (
                <TouchableOpacity
                  style={[styles.dangerBtn, requestMutation.isPending && styles.disabled]}
                  onPress={() => requestMutation.mutate(log.id)}
                  disabled={requestMutation.isPending}
                >
                  <Text style={styles.primaryBtnText}>
                    {log.status === 'off_hire_requested' ? 'Chase off-hire' : 'Request off-hire'}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.secondaryBtn} onPress={() => openEdit(log)}>
                <Text style={styles.secondaryBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '700', color: '#4a026f' },
  subtitle: { fontSize: 13, color: '#707173', marginTop: 4, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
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
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 },
  primaryBtn: {
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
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
  dangerBtn: {
    backgroundColor: '#8a1c3a',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
  },
  disabled: { opacity: 0.6 },
  form: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8e8e8',
    padding: 12,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#4a026f', marginBottom: 8 },
  hint: { color: '#8a1c3a', marginBottom: 8, fontSize: 12 },
  label: { fontSize: 13, fontWeight: '700', color: '#4a026f', marginBottom: 6 },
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
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#3d0a5c', marginRight: 8 },
  badge: {
    backgroundColor: '#ede7f6',
    color: '#4a026f',
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: '700',
  },
  meta: { fontSize: 13, color: '#5c5168', marginTop: 4 },
  overdueText: { color: '#b71c1c', fontWeight: '700' },
  dueSoonText: { color: '#e65100', fontWeight: '700' },
  notesText: { fontSize: 12, color: '#707173', marginTop: 6 },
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
