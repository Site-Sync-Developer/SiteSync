import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Modal,
  Pressable,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useAuthContext,
  useCompanyContext,
  usersService,
  vehiclesService,
} from '@sitesync/shared';
import type { User, Vehicle, VehicleAssignment, VehicleWritePayload } from '@sitesync/shared';
import type { DashboardStackParamList } from '../../navigation/DashboardStack';

type Draft = {
  registration: string;
  make: string;
  model: string;
  nickname: string;
  fuel_card_number: string;
  tracker_id: string;
  notes: string;
};

const emptyDraft = (): Draft => ({
  registration: '',
  make: '',
  model: '',
  nickname: '',
  fuel_card_number: '',
  tracker_id: '',
  notes: '',
});

function errorMessage(e: unknown, fallback: string): string {
  const err = e as { response?: { data?: { error?: string } }; message?: string };
  return err.response?.data?.error || err.message || fallback;
}

function personName(person?: { first_name: string; last_name: string } | null): string {
  if (!person) return 'Unassigned';
  const name = `${person.first_name} ${person.last_name}`.trim();
  return name || 'Unassigned';
}

function formatWhen(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function vehicleTitle(vehicle: Vehicle): string {
  return [vehicle.make, vehicle.model].filter(Boolean).join(' ');
}

export function VehiclesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<DashboardStackParamList>>();
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  const queryClient = useQueryClient();
  const canDeactivate = user?.role === 'admin' || user?.role === 'superadmin';
  const [editor, setEditor] = useState<{ vehicle: Vehicle | null; draft: Draft } | null>(null);
  const [assigning, setAssigning] = useState<Vehicle | null>(null);
  const [historyFor, setHistoryFor] = useState<Vehicle | null>(null);
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});

  const vehiclesKey = ['vehicles', activeCompanyId ?? 'active'] as const;
  const { data: vehicles = [], isLoading, refetch, isRefetching } = useQuery({
    queryKey: vehiclesKey,
    queryFn: () => vehiclesService.list(),
    enabled: user?.role !== 'superadmin' || Boolean(activeCompanyId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['vehicles'] });
  };

  const acknowledgeMutation = useMutation({
    mutationFn: ({ id, condition_notes }: { id: string; condition_notes?: string }) =>
      vehiclesService.acknowledge(id, condition_notes ? { condition_notes } : {}),
    onSuccess: async () => {
      await invalidate();
    },
    onError: (e: unknown) => Alert.alert('Could not acknowledge', errorMessage(e, 'Could not acknowledge responsibility')),
  });

  const saveMutation = useMutation({
    mutationFn: async ({ vehicle, draft }: { vehicle: Vehicle | null; draft: Draft }) => {
      const payload: VehicleWritePayload = {
        registration: draft.registration,
        make: draft.make.trim() || null,
        model: draft.model.trim() || null,
        nickname: draft.nickname.trim() || null,
        fuel_card_number: draft.fuel_card_number.trim() || null,
        tracker_id: draft.tracker_id.trim() || null,
        notes: draft.notes.trim() || null,
      };
      if (vehicle) return vehiclesService.update(vehicle.id, payload);
      return vehiclesService.create(payload);
    },
    onSuccess: async () => {
      await invalidate();
      setEditor(null);
    },
    onError: (e: unknown) => Alert.alert('Save failed', errorMessage(e, 'Could not save vehicle')),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => vehiclesService.deactivate(id),
    onSuccess: async () => {
      await invalidate();
    },
    onError: (e: unknown) => Alert.alert('Could not deactivate', errorMessage(e, 'Could not deactivate vehicle')),
  });

  const confirmDeactivate = (vehicle: Vehicle) => {
    Alert.alert(
      'Deactivate vehicle',
      `Deactivate ${vehicle.registration}? The responsible driver will be cleared and the open handover closed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Deactivate', style: 'destructive', onPress: () => deactivateMutation.mutate(vehicle.id) },
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#4a026f" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Vehicles</Text>
      <Text style={styles.subheader}>
        Company vans, the responsible driver logged to each one, and whether they have signed off.
      </Text>
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setEditor({ vehicle: null, draft: emptyDraft() })}
        >
          <Text style={styles.addBtnText}>Add vehicle</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.trackBtn} onPress={() => navigation.navigate('FleetLive')}>
          <Text style={styles.trackBtnText}>Live tracking & fuel</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={vehicles}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
        ListEmptyComponent={<Text style={styles.empty}>No active vehicles yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.reg}>{item.registration}</Text>
                <Text style={styles.meta}>
                  {vehicleTitle(item) || 'Make / model not set'}
                  {item.nickname ? ` · ${item.nickname}` : ''}
                </Text>
              </View>
              <StatusBadge vehicle={item} />
            </View>
            <Text style={styles.driverLabel}>Responsible driver</Text>
            <Text style={styles.driverName}>
              {item.assigned_user ? personName(item.assigned_user) : 'No driver logged'}
            </Text>
            {item.assigned_user ? (
              <Text style={styles.driverMeta}>
                {item.responsibility_acknowledged
                  ? `Acknowledged ${formatWhen(item.acknowledged_at)}`
                  : 'Awaiting sign-off'}
              </Text>
            ) : null}
            {user?.id === item.assigned_user_id && !item.responsibility_acknowledged ? (
              <View style={styles.ackBox}>
                <Text style={styles.driverMeta}>You are the responsible driver. Sign off to confirm it.</Text>
                <TextInput
                  style={styles.input}
                  value={ackNotes[item.id] ?? ''}
                  onChangeText={(value) => setAckNotes((prev) => ({ ...prev, [item.id]: value }))}
                  placeholder="Condition or mileage note (optional)"
                  placeholderTextColor="#8c8c8c"
                />
                <TouchableOpacity
                  style={styles.ackBtn}
                  disabled={acknowledgeMutation.isPending}
                  onPress={() =>
                    acknowledgeMutation.mutate({
                      id: item.id,
                      condition_notes: (ackNotes[item.id] ?? '').trim() || undefined,
                    })
                  }
                >
                  <Text style={styles.ackBtnText}>Acknowledge responsibility</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            {(item.fuel_card_number || item.tracker_id) ? (
              <Text style={styles.meta}>
                {item.fuel_card_number ? `Fuel card ${item.fuel_card_number}` : ''}
                {item.fuel_card_number && item.tracker_id ? ' · ' : ''}
                {item.tracker_id ? `Tracker ${item.tracker_id}` : ''}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() =>
                  setEditor({
                    vehicle: item,
                    draft: {
                      registration: item.registration,
                      make: item.make ?? '',
                      model: item.model ?? '',
                      nickname: item.nickname ?? '',
                      fuel_card_number: item.fuel_card_number ?? '',
                      tracker_id: item.tracker_id ?? '',
                      notes: item.notes ?? '',
                    },
                  })
                }
              >
                <Text style={styles.actionText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setAssigning(item)}>
                <Text style={styles.actionText}>Assign / Change driver</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setHistoryFor(item)}>
                <Text style={styles.actionText}>Handover history</Text>
              </TouchableOpacity>
              {canDeactivate ? (
                <TouchableOpacity style={styles.actionBtnDanger} onPress={() => confirmDeactivate(item)}>
                  <Text style={styles.actionTextDanger}>Deactivate</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}
      />
      {editor ? (
        <VehicleFormModal
          title={editor.vehicle ? `Edit ${editor.vehicle.registration}` : 'Add vehicle'}
          draft={editor.draft}
          saving={saveMutation.isPending}
          onClose={() => setEditor(null)}
          onSave={(draft) => saveMutation.mutate({ vehicle: editor.vehicle, draft })}
        />
      ) : null}
      {assigning ? (
        <AssignDriverModal
          vehicle={assigning}
          onClose={() => setAssigning(null)}
          onDone={async () => {
            setAssigning(null);
            await invalidate();
          }}
        />
      ) : null}
      {historyFor ? <HistoryModal vehicle={historyFor} onClose={() => setHistoryFor(null)} /> : null}
    </View>
  );
}

function StatusBadge({ vehicle }: { vehicle: Vehicle }) {
  if (!vehicle.assigned_user) {
    return (
      <View style={[styles.badge, styles.badgeNeutral]}>
        <Text style={styles.badgeNeutralText}>No driver</Text>
      </View>
    );
  }
  if (vehicle.responsibility_acknowledged) {
    return (
      <View style={[styles.badge, styles.badgeOk]}>
        <Text style={styles.badgeOkText}>Acknowledged</Text>
      </View>
    );
  }
  return (
    <View style={[styles.badge, styles.badgeWait]}>
      <Text style={styles.badgeWaitText}>Awaiting sign-off</Text>
    </View>
  );
}

function VehicleFormModal({
  title,
  draft,
  saving,
  onClose,
  onSave,
}: {
  title: string;
  draft: Draft;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: Draft) => void;
}) {
  const [form, setForm] = useState(draft);
  const set = (key: keyof Draft) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalBody}>
            <Field label="Registration" value={form.registration} onChangeText={set('registration')} autoCapitalize="characters" />
            <Field label="Make" value={form.make} onChangeText={set('make')} />
            <Field label="Model" value={form.model} onChangeText={set('model')} />
            <Field label="Nickname" value={form.nickname} onChangeText={set('nickname')} />
            <Field label="Fuel card number" value={form.fuel_card_number} onChangeText={set('fuel_card_number')} />
            <Field label="Tracker ID" value={form.tracker_id} onChangeText={set('tracker_id')} />
            <Field label="Notes" value={form.notes} onChangeText={set('notes')} multiline />
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveBtn}
              disabled={saving}
              onPress={() => {
                if (!form.registration.trim()) {
                  Alert.alert('Registration required', 'Enter the vehicle registration.');
                  return;
                }
                onSave(form);
              }}
            >
              {saving ? <ActivityIndicator color="#2b1f39" /> : <Text style={styles.saveText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMulti]}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        placeholderTextColor="#8c8c8c"
      />
    </View>
  );
}

function AssignDriverModal({
  vehicle,
  onClose,
  onDone,
}: {
  vehicle: Vehicle;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { user, activeCompanyId } = useCompanyAndUser();
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users', 'vehicle-assign', activeCompanyId],
    queryFn: () =>
      usersService.getAll(
        user?.role === 'superadmin' && activeCompanyId
          ? { company_id: activeCompanyId, active_only: true }
          : { active_only: true }
      ),
  });
  const staff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.role !== 'superadmin' && u.is_active)
      .filter((u) => {
        if (!q) return true;
        return `${u.first_name} ${u.last_name} ${u.email} ${u.role}`.toLowerCase().includes(q);
      });
  }, [users, search]);

  const assignMutation = useMutation({
    mutationFn: (userId: string | null) =>
      vehiclesService.assign(vehicle.id, { user_id: userId, notes: notes.trim() || undefined }),
    onSuccess: () => onDone(),
    onError: (e: unknown) => Alert.alert('Assignment failed', errorMessage(e, 'Could not update the driver')),
  });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Assign / Change driver</Text>
          <Text style={styles.modalSubtitle}>
            {vehicle.registration} · current responsible driver: {personName(vehicle.assigned_user)}
          </Text>
          <View style={styles.modalBodyTight}>
            <Text style={styles.inputLabel}>Handover note (optional)</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="Keys, damage, mileage..."
              placeholderTextColor="#8c8c8c"
            />
            <TextInput
              style={[styles.input, { marginTop: 10 }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Search active staff"
              placeholderTextColor="#8c8c8c"
            />
          </View>
          {isLoading ? (
            <ActivityIndicator color="#4a026f" style={{ margin: 20 }} />
          ) : (
            <FlatList
              data={staff}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 320 }}
              ListEmptyComponent={<Text style={styles.empty}>No active staff found.</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.staffRow}
                  disabled={assignMutation.isPending}
                  onPress={() => assignMutation.mutate(item.id)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driverName}>{personName(item)}</Text>
                    <Text style={styles.meta}>
                      {item.email} · {item.role}
                    </Text>
                  </View>
                  {item.id === vehicle.assigned_user_id ? <Text style={styles.currentTag}>Current</Text> : null}
                </TouchableOpacity>
              )}
            />
          )}
          <View style={styles.modalFooter}>
            <TouchableOpacity
              style={styles.actionBtnDanger}
              disabled={assignMutation.isPending || !vehicle.assigned_user_id}
              onPress={() => assignMutation.mutate(null)}
            >
              <Text style={styles.actionTextDanger}>Unassign</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={assignMutation.isPending}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function useCompanyAndUser() {
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  return { user, activeCompanyId };
}

function HistoryModal({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const { data: rows = [], isLoading, isError, error } = useQuery({
    queryKey: ['vehicles', vehicle.id, 'history'],
    queryFn: () => vehiclesService.history(vehicle.id),
  });
  const ordered = useMemo(() => [...rows].reverse(), [rows]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Handover history</Text>
          <Text style={styles.modalSubtitle}>{vehicle.registration}</Text>
          {isLoading ? (
            <ActivityIndicator color="#4a026f" style={{ margin: 24 }} />
          ) : isError ? (
            <Text style={styles.empty}>{errorMessage(error, 'Could not load history')}</Text>
          ) : (
            <ScrollView contentContainerStyle={styles.modalBody}>
              {ordered.length === 0 ? <Text style={styles.empty}>No handovers recorded.</Text> : null}
              {ordered.map((row) => (
                <HistoryRow key={row.id} row={row} />
              ))}
            </ScrollView>
          )}
          <View style={styles.modalFooter}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function HistoryRow({ row }: { row: VehicleAssignment }) {
  const open = !row.unassigned_at;
  return (
    <View style={styles.historyCard}>
      <Text style={styles.driverName}>{personName(row.user)}</Text>
      <Text style={styles.meta}>Responsible driver{open ? ' · current' : ''}</Text>
      <Text style={styles.historyLine}>Responsibility from {formatWhen(row.assigned_at)}</Text>
      <Text style={styles.historyLine}>
        {row.unassigned_at ? `Handed over ${formatWhen(row.unassigned_at)}` : 'Still responsible'}
      </Text>
      <Text style={styles.historyLine}>
        {row.acknowledged_at ? `Signed off ${formatWhen(row.acknowledged_at)}` : 'Awaiting sign-off'}
      </Text>
      <Text style={styles.meta}>Assigned by {row.assigned_by ? personName(row.assigned_by) : '—'}</Text>
      {row.notes ? <Text style={styles.historyLine}>Handover note: {row.notes}</Text> : null}
      {row.condition_notes ? <Text style={styles.historyLine}>Condition: {row.condition_notes}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#d8cfe5', padding: 16 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { fontSize: 28, fontWeight: '700', color: '#161616' },
  subheader: { fontSize: 14, color: '#6f6f78', marginTop: 4, marginBottom: 14 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  addBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    backgroundColor: '#4a026f',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addBtnText: { color: '#fff', fontWeight: '700' },
  trackBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4a026f',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  trackBtnText: { color: '#4a026f', fontWeight: '700' },
  empty: { textAlign: 'center', color: '#7a7a84', marginTop: 24, marginBottom: 12 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  reg: { fontSize: 22, fontWeight: '800', color: '#3d0a5c', letterSpacing: 0.4 },
  meta: { fontSize: 13, color: '#6d5a7a', marginTop: 4 },
  driverLabel: {
    marginTop: 12,
    fontSize: 11,
    fontWeight: '700',
    color: '#4a026f',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  driverName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginTop: 2 },
  driverMeta: { fontSize: 13, color: '#5c4a6e', marginTop: 2 },
  ackBox: { marginTop: 10 },
  ackBtn: {
    marginTop: 8,
    backgroundColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ackBtnText: { color: '#fff', fontWeight: '800' },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  badgeOk: { backgroundColor: '#e8f5e9' },
  badgeOkText: { color: '#2e7d32', fontWeight: '700', fontSize: 12 },
  badgeWait: { backgroundColor: '#fff4e5' },
  badgeWaitText: { color: '#e65100', fontWeight: '700', fontSize: 12 },
  badgeNeutral: { backgroundColor: '#ececf2' },
  badgeNeutralText: { color: '#5c5c66', fontWeight: '700', fontSize: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  actionBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#c6b4d3',
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionText: { color: '#4a026f', fontWeight: '700', fontSize: 13 },
  actionBtnDanger: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#f2cccc',
    backgroundColor: '#fff5f5',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionTextDanger: { color: '#c62828', fontWeight: '700', fontSize: 13 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '92%',
    backgroundColor: '#f7f3fb',
    borderRadius: 16,
    overflow: 'hidden',
  },
  modalTitle: { fontSize: 22, fontWeight: '700', color: '#1a1a1a', paddingHorizontal: 16, paddingTop: 16 },
  modalSubtitle: { color: '#6f6f78', paddingHorizontal: 16, marginTop: 4, marginBottom: 8 },
  modalBody: { padding: 16 },
  modalBodyTight: { paddingHorizontal: 16, paddingBottom: 8 },
  modalFooter: {
    borderTopWidth: 1,
    borderTopColor: '#ececf1',
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  inputLabel: { color: '#444', fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#1f1f25',
  },
  inputMulti: { minHeight: 72, textAlignVertical: 'top' },
  cancelBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#fff',
  },
  cancelText: { color: '#444', fontWeight: '600' },
  saveBtn: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#4a026f',
    minWidth: 88,
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontWeight: '700' },
  staffRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#efeaf4',
    flexDirection: 'row',
    alignItems: 'center',
  },
  currentTag: { color: '#4a026f', fontWeight: '700', fontSize: 12 },
  historyCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eadff3',
    padding: 12,
    marginBottom: 10,
  },
  historyLine: { fontSize: 13, color: '#3d3148', marginTop: 4 },
});
