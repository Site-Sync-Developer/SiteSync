import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import {
  projectsService,
  snagsService,
  snagOutstandingCount,
  snagPriorityLabel,
  snagStatusLabel,
  uploadsService,
  useAuthContext,
  usersService,
  SNAG_PRIORITIES,
  SNAG_STATUSES,
  type Snag,
  type SnagPriority,
  type SnagStatus,
} from '@sitesync/shared';

function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function jobLabel(name: string, jobNumber?: string | null): string {
  return jobNumber ? `${jobNumber} · ${name}` : name;
}

function personName(first?: string, last?: string): string {
  return `${first ?? ''} ${last ?? ''}`.trim();
}

async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera needed', 'Allow camera access to photograph the snag.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    return res.canceled ? null : res.assets[0]?.uri ?? null;
  }
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Photos needed', 'Allow photo access to attach a picture of the snag.');
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 0.85,
  });
  return res.canceled ? null : res.assets[0]?.uri ?? null;
}

function statusColor(status: Snag['status']): string {
  if (status === 'open') return '#8a3a12';
  if (status === 'in_progress') return '#4a026f';
  if (status === 'fixed') return '#1b5e20';
  return '#1a237e';
}

export function SnagsScreen() {
  const route = useRoute();
  const presetId = (route.params as { projectId?: string } | undefined)?.projectId;
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const canManage = user?.role === 'admin' || user?.role === 'supervisor' || user?.role === 'superadmin';
  const canDelete = user?.role === 'admin' || user?.role === 'superadmin';

  const [projectFilter, setProjectFilter] = useState(presetId ?? '');
  const [statusFilter, setStatusFilter] = useState<SnagStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<SnagPriority | 'all'>('all');
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<SnagPriority>('medium');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [beforeUri, setBeforeUri] = useState<string | null>(null);
  const [signOffNotes, setSignOffNotes] = useState('');
  const [reopenReason, setReopenReason] = useState('');

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersService.getAll({ active_only: true }),
    enabled: canManage,
  });
  const { data: list, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['snags', 'admin', projectFilter || 'all', statusFilter, priorityFilter],
    queryFn: () =>
      snagsService.list({
        ...(projectFilter ? { project_id: projectFilter } : {}),
        ...(statusFilter === 'all' ? {} : { status: statusFilter }),
        ...(priorityFilter === 'all' ? {} : { priority: priorityFilter }),
      }),
  });

  const staff = useMemo(
    () => users.filter((person) => person.role === 'staff' || person.role === 'supervisor'),
    [users]
  );
  const snags = list?.snags ?? [];
  const outstanding = snagOutstandingCount(list?.summary ?? { open: 0, inProgress: 0 });
  const selected = snags.find((item) => item.id === selectedId) ?? null;
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['snags'] });

  const createMutation = useMutation({
    mutationFn: async () => {
      const projectId = projectFilter || presetId;
      if (!projectId) throw new Error('Choose the job');
      if (!title.trim()) throw new Error('Add a title');
      const beforeUrl = beforeUri
        ? await uploadsService.uploadChatAttachment({
            uri: beforeUri,
            name: `snag-before-${Date.now()}.jpg`,
            type: 'image/jpeg',
          })
        : null;
      return snagsService.create({
        project_id: projectId,
        title: title.trim(),
        location: location.trim() || null,
        description: description.trim() || null,
        priority,
        before_photo_url: beforeUrl,
        photo_urls: beforeUrl ? [beforeUrl] : [],
        assigned_to_id: assigneeId || null,
        due_date: dueDate.trim() ? dueDate.trim() : null,
      });
    },
    onSuccess: async () => {
      await invalidate();
      setCreating(false);
      setTitle('');
      setLocation('');
      setDescription('');
      setPriority('medium');
      setAssigneeId('');
      setDueDate('');
      setBeforeUri(null);
      Alert.alert('Snag logged', 'It is on the job snag list.');
    },
    onError: (err) => Alert.alert('Could not log snag', errorText(err, 'Try again in a moment.')),
  });

  const assignMutation = useMutation({
    mutationFn: (body: { id: string; assigned_to_id: string | null; due_date: string | null }) =>
      snagsService.update(body.id, { assigned_to_id: body.assigned_to_id, due_date: body.due_date }),
    onSuccess: invalidate,
    onError: (err) => Alert.alert('Could not assign', errorText(err, 'Try again in a moment.')),
  });

  const signOffMutation = useMutation({
    mutationFn: (id: string) => snagsService.signOff(id, { sign_off_notes: signOffNotes.trim() || null }),
    onSuccess: async () => {
      await invalidate();
      setSignOffNotes('');
      Alert.alert('Signed off', 'This snag is closed.');
    },
    onError: (err) => Alert.alert('Could not sign off', errorText(err, 'Try again in a moment.')),
  });

  const reopenMutation = useMutation({
    mutationFn: (id: string) => snagsService.reopen(id, { reason: reopenReason.trim() || null }),
    onSuccess: async () => {
      await invalidate();
      setReopenReason('');
      Alert.alert('Reopened', 'The snag is open again.');
    },
    onError: (err) => Alert.alert('Could not reopen', errorText(err, 'Try again in a moment.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => snagsService.remove(id),
    onSuccess: async () => {
      setSelectedId(null);
      await invalidate();
    },
    onError: (err) => Alert.alert('Could not delete', errorText(err, 'Try again in a moment.')),
  });

  const busy =
    createMutation.isPending ||
    assignMutation.isPending ||
    signOffMutation.isPending ||
    reopenMutation.isPending ||
    deleteMutation.isPending;

  const confirmDelete = (item: Snag) => {
    Alert.alert('Delete snag', `Delete "${item.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(item.id) },
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        <Text style={styles.lead}>
          {outstanding === 0
            ? 'No open snags in this view.'
            : `${outstanding} open · ${list?.summary.fixed ?? 0} fixed · ${list?.summary.signedOff ?? 0} signed off`}
        </Text>

        <Text style={styles.label}>Job</Text>
        <View style={styles.chips}>
          <TouchableOpacity
            style={[styles.chip, projectFilter === '' && styles.chipOn]}
            onPress={() => setProjectFilter('')}
          >
            <Text style={[styles.chipText, projectFilter === '' && styles.chipTextOn]}>All jobs</Text>
          </TouchableOpacity>
          {projects.map((project) => {
            const active = projectFilter === project.id;
            return (
              <TouchableOpacity
                key={project.id}
                style={[styles.chip, active && styles.chipOn]}
                onPress={() => setProjectFilter(project.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {jobLabel(project.name, project.job_number)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Status</Text>
        <View style={styles.chips}>
          <TouchableOpacity
            style={[styles.chip, statusFilter === 'all' && styles.chipOn]}
            onPress={() => setStatusFilter('all')}
          >
            <Text style={[styles.chipText, statusFilter === 'all' && styles.chipTextOn]}>All</Text>
          </TouchableOpacity>
          {SNAG_STATUSES.map((status) => {
            const active = statusFilter === status;
            return (
              <TouchableOpacity key={status} style={[styles.chip, active && styles.chipOn]} onPress={() => setStatusFilter(status)}>
                <Text style={[styles.chipText, active && styles.chipTextOn]}>{snagStatusLabel(status)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Priority</Text>
        <View style={styles.chips}>
          <TouchableOpacity
            style={[styles.chip, priorityFilter === 'all' && styles.chipOn]}
            onPress={() => setPriorityFilter('all')}
          >
            <Text style={[styles.chipText, priorityFilter === 'all' && styles.chipTextOn]}>All</Text>
          </TouchableOpacity>
          {SNAG_PRIORITIES.map((item) => {
            const active = priorityFilter === item;
            return (
              <TouchableOpacity key={item} style={[styles.chip, active && styles.chipOn]} onPress={() => setPriorityFilter(item)}>
                <Text style={[styles.chipText, active && styles.chipTextOn]}>{snagPriorityLabel(item)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={styles.primary} onPress={() => setCreating((open) => !open)} disabled={busy}>
          <Text style={styles.primaryText}>{creating ? 'Close form' : 'Log a snag'}</Text>
        </TouchableOpacity>

        {creating ? (
          <View style={styles.card}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={styles.input}
              placeholder="Chipped skirting in Plot 4 hallway"
              placeholderTextColor="#897c98"
              value={title}
              onChangeText={setTitle}
            />
            <Text style={styles.label}>Location</Text>
            <TextInput
              style={styles.input}
              placeholder="Plot 4 — Kitchen / First floor"
              placeholderTextColor="#897c98"
              value={location}
              onChangeText={setLocation}
            />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="What needs putting right"
              placeholderTextColor="#897c98"
              value={description}
              onChangeText={setDescription}
              multiline
            />
            <Text style={styles.label}>Priority</Text>
            <View style={styles.chips}>
              {SNAG_PRIORITIES.map((item) => {
                const active = priority === item;
                return (
                  <TouchableOpacity key={item} style={[styles.chip, active && styles.chipOn]} onPress={() => setPriority(item)}>
                    <Text style={[styles.chipText, active && styles.chipTextOn]}>{snagPriorityLabel(item)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.label}>Assign</Text>
            <View style={styles.chips}>
              <TouchableOpacity style={[styles.chip, assigneeId === '' && styles.chipOn]} onPress={() => setAssigneeId('')}>
                <Text style={[styles.chipText, assigneeId === '' && styles.chipTextOn]}>Unassigned</Text>
              </TouchableOpacity>
              {staff.map((person) => {
                const active = assigneeId === person.id;
                return (
                  <TouchableOpacity key={person.id} style={[styles.chip, active && styles.chipOn]} onPress={() => setAssigneeId(person.id)}>
                    <Text style={[styles.chipText, active && styles.chipTextOn]}>
                      {personName(person.first_name, person.last_name)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.label}>Due date</Text>
            <TextInput
              style={styles.input}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#897c98"
              value={dueDate}
              onChangeText={setDueDate}
              autoCapitalize="none"
            />
            <View style={styles.row}>
              <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('camera').then(setBeforeUri)} disabled={busy}>
                <Text style={styles.secondaryText}>Before photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('library').then(setBeforeUri)} disabled={busy}>
                <Text style={styles.secondaryText}>Choose photo</Text>
              </TouchableOpacity>
            </View>
            {beforeUri ? <Image source={{ uri: beforeUri }} style={styles.preview} /> : null}
            <TouchableOpacity style={[styles.primary, busy && styles.disabled]} onPress={() => createMutation.mutate()} disabled={busy}>
              {createMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Save snag</Text>}
            </TouchableOpacity>
          </View>
        ) : null}

        {isLoading ? <ActivityIndicator color="#4a026f" style={styles.loader} /> : null}
        {!isLoading && snags.length === 0 ? <Text style={styles.empty}>No snags match this filter.</Text> : null}

        {snags.map((item) => {
          const open = selected?.id === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              onPress={() => {
                setSelectedId(open ? null : item.id);
                setSignOffNotes('');
                setReopenReason('');
                setDueDate('');
              }}
            >
              <View style={styles.cardTop}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={[styles.badge, { color: statusColor(item.status) }]}>{snagStatusLabel(item.status)}</Text>
              </View>
              <Text style={styles.meta}>
                {snagPriorityLabel(item.priority)}
                {item.location ? ` · ${item.location}` : ''}
                {item.project_name ? ` · ${jobLabel(item.project_name, item.job_number)}` : ''}
              </Text>
              {item.assigned_to_name ? <Text style={styles.meta}>Assigned to {item.assigned_to_name}</Text> : null}
              {open ? (
                <View>
                  {item.description ? <Text style={styles.body}>{item.description}</Text> : null}
                  {item.raised_by_name ? <Text style={styles.meta}>Raised by {item.raised_by_name}</Text> : null}
                  {item.due_date ? (
                    <Text style={styles.meta}>Due {new Date(item.due_date).toLocaleDateString('en-GB')}</Text>
                  ) : null}
                  {item.before_photo_url ? (
                    <View>
                      <Text style={styles.label}>Before</Text>
                      <Image source={{ uri: item.before_photo_url }} style={styles.preview} />
                    </View>
                  ) : null}
                  {(item.photo_urls ?? []).filter((url) => url !== item.before_photo_url).map((url) => (
                    <Image key={url} source={{ uri: url }} style={styles.preview} />
                  ))}
                  {item.after_photo_url ? (
                    <View>
                      <Text style={styles.label}>After</Text>
                      <Image source={{ uri: item.after_photo_url }} style={styles.preview} />
                    </View>
                  ) : null}
                  {item.fix_notes ? <Text style={styles.body}>Fix notes: {item.fix_notes}</Text> : null}
                  {item.fixed_by_name ? <Text style={styles.meta}>Fixed by {item.fixed_by_name}</Text> : null}
                  {item.sign_off_notes ? <Text style={styles.body}>{item.sign_off_notes}</Text> : null}
                  {item.signed_off_by_name ? <Text style={styles.meta}>Signed off by {item.signed_off_by_name}</Text> : null}

                  {canManage ? (
                    <View>
                      <Text style={styles.label}>Assign</Text>
                      <View style={styles.chips}>
                        {staff.map((person) => (
                          <TouchableOpacity
                            key={person.id}
                            style={styles.chip}
                            onPress={() =>
                              assignMutation.mutate({
                                id: item.id,
                                assigned_to_id: person.id,
                                due_date: dueDate.trim() || item.due_date || null,
                              })
                            }
                          >
                            <Text style={styles.chipText}>{personName(person.first_name, person.last_name)}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={styles.input}
                        placeholder="Due date YYYY-MM-DD"
                        placeholderTextColor="#897c98"
                        value={dueDate}
                        onChangeText={setDueDate}
                        autoCapitalize="none"
                      />
                    </View>
                  ) : null}

                  {canManage && item.status === 'fixed' ? (
                    <View>
                      <Text style={styles.label}>Sign-off notes</Text>
                      <TextInput
                        style={[styles.input, styles.multiline]}
                        placeholder="Checked on site"
                        placeholderTextColor="#897c98"
                        value={signOffNotes}
                        onChangeText={setSignOffNotes}
                        multiline
                      />
                      <TouchableOpacity style={styles.primary} onPress={() => signOffMutation.mutate(item.id)} disabled={busy}>
                        <Text style={styles.primaryText}>Sign off</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {canManage && (item.status === 'fixed' || item.status === 'signed_off') ? (
                    <View>
                      <Text style={styles.label}>Reopen reason</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Still not right"
                        placeholderTextColor="#897c98"
                        value={reopenReason}
                        onChangeText={setReopenReason}
                      />
                      <TouchableOpacity style={styles.secondary} onPress={() => reopenMutation.mutate(item.id)} disabled={busy}>
                        <Text style={styles.secondaryText}>Reopen</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {canDelete ? (
                    <TouchableOpacity style={styles.danger} onPress={() => confirmDelete(item)} disabled={busy}>
                      <Text style={styles.dangerText}>Delete</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#d8cfe5' },
  content: { padding: 16, paddingBottom: 48 },
  lead: { color: '#3d2a4d', fontSize: 15, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  chipOn: { backgroundColor: '#4a026f' },
  chipText: { color: '#3d2a4d', fontWeight: '600', fontSize: 13 },
  chipTextOn: { color: '#fff' },
  card: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: '#2b1f39' },
  badge: { fontSize: 12, fontWeight: '700' },
  meta: { marginTop: 4, color: '#5d5568', fontSize: 13 },
  body: { marginTop: 8, color: '#2b1f39', fontSize: 14 },
  label: { marginTop: 8, marginBottom: 6, color: '#3d2a4d', fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(74,2,111,0.2)',
    borderRadius: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#2b1f39',
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  primary: {
    backgroundColor: '#4a026f',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: {
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  secondaryText: { color: '#4a026f', fontWeight: '700' },
  danger: { marginTop: 12, alignSelf: 'flex-start' },
  dangerText: { color: '#b71c1c', fontWeight: '700' },
  preview: { width: 140, height: 100, borderRadius: 8, marginTop: 8 },
  empty: { color: '#5d5568', marginTop: 16 },
  loader: { marginTop: 20 },
  disabled: { opacity: 0.6 },
});
