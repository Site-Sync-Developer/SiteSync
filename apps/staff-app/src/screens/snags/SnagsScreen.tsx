import React, { useState } from 'react';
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
  snagMatchesStaffFilter,
  snagOutstandingCount,
  snagPriorityLabel,
  snagStatusLabel,
  uploadsService,
  type Snag,
  type SnagPriority,
  type SnagStaffFilter,
} from '@sitesync/shared';

const PRIORITIES: SnagPriority[] = ['low', 'medium', 'high', 'urgent'];
const FILTERS: { id: SnagStaffFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'fixed', label: 'Fixed' },
  { id: 'all', label: 'All' },
];

function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function jobLabel(name: string, jobNumber?: string | null): string {
  return jobNumber ? `${jobNumber} · ${name}` : name;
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
  const queryClient = useQueryClient();

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });
  const { data: list, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['snags', presetId ?? 'all'],
    queryFn: () => snagsService.list(presetId ? { project_id: presetId } : undefined),
  });

  const [filter, setFilter] = useState<SnagStaffFilter>('open');
  const [projectId, setProjectId] = useState(presetId ?? '');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<SnagPriority>('medium');
  const [beforeUri, setBeforeUri] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fixNotes, setFixNotes] = useState('');
  const [afterUri, setAfterUri] = useState<string | null>(null);

  const snags = (list?.snags ?? []).filter((item) => snagMatchesStaffFilter(item.status, filter));
  const outstanding = snagOutstandingCount(list?.summary ?? { open: 0, inProgress: 0 });
  const selected = (list?.snags ?? []).find((item) => item.id === selectedId) ?? null;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['snags'] });

  const createMutation = useMutation({
    mutationFn: async () => {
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
      });
    },
    onSuccess: async () => {
      await invalidate();
      setCreating(false);
      setTitle('');
      setLocation('');
      setDescription('');
      setPriority('medium');
      setBeforeUri(null);
      Alert.alert('Snag logged', 'The office can see it on the job.');
    },
    onError: (err) => Alert.alert('Could not log snag', errorText(err, 'Try again in a moment.')),
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => snagsService.update(id, { status: 'in_progress' }),
    onSuccess: invalidate,
    onError: (err) => Alert.alert('Could not start', errorText(err, 'Try again in a moment.')),
  });

  const fixMutation = useMutation({
    mutationFn: async (id: string) => {
      const afterUrl = afterUri
        ? await uploadsService.uploadChatAttachment({
            uri: afterUri,
            name: `snag-after-${Date.now()}.jpg`,
            type: 'image/jpeg',
          })
        : null;
      return snagsService.fix(id, {
        fix_notes: fixNotes.trim() || null,
        after_photo_url: afterUrl,
      });
    },
    onSuccess: async () => {
      await invalidate();
      setFixNotes('');
      setAfterUri(null);
      Alert.alert('Marked fixed', 'A manager can sign it off from the office.');
    },
    onError: (err) => Alert.alert('Could not mark fixed', errorText(err, 'Try again in a moment.')),
  });

  const busy = createMutation.isPending || startMutation.isPending || fixMutation.isPending;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        <Text style={styles.lead}>
          {outstanding === 0
            ? 'No open snags on this view.'
            : `${outstanding} open snag${outstanding === 1 ? '' : 's'} still to fix.`}
        </Text>

        <View style={styles.chips}>
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.chip, active && styles.chipOn]}
                onPress={() => setFilter(item.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextOn]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={styles.primary} onPress={() => setCreating((open) => !open)} disabled={busy}>
          <Text style={styles.primaryText}>{creating ? 'Close form' : 'Log a snag'}</Text>
        </TouchableOpacity>

        {creating ? (
          <View style={styles.card}>
            <Text style={styles.label}>Job</Text>
            {presetId ? (
              <Text style={styles.meta}>
                {jobLabel(
                  projects.find((project) => project.id === presetId)?.name ?? 'This job',
                  projects.find((project) => project.id === presetId)?.job_number
                )}
              </Text>
            ) : projects.length === 0 ? (
              <Text style={styles.meta}>No jobs are assigned to you yet.</Text>
            ) : (
              <View style={styles.chips}>
                {projects.map((project) => {
                  const active = project.id === projectId;
                  return (
                    <TouchableOpacity
                      key={project.id}
                      style={[styles.chip, active && styles.chipOn]}
                      onPress={() => setProjectId(project.id)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextOn]}>
                        {jobLabel(project.name, project.job_number)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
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
            <Text style={styles.label}>Priority</Text>
            <View style={styles.chips}>
              {PRIORITIES.map((item) => {
                const active = priority === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.chip, active && styles.chipOn]}
                    onPress={() => setPriority(item)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextOn]}>{snagPriorityLabel(item)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="What needs putting right"
              placeholderTextColor="#897c98"
              value={description}
              onChangeText={setDescription}
              multiline
            />
            <Text style={styles.label}>Before photo</Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('camera').then(setBeforeUri)} disabled={busy}>
                <Text style={styles.secondaryText}>Take photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('library').then(setBeforeUri)} disabled={busy}>
                <Text style={styles.secondaryText}>Choose photo</Text>
              </TouchableOpacity>
            </View>
            {beforeUri ? <Image source={{ uri: beforeUri }} style={styles.preview} /> : null}
            <TouchableOpacity
              style={[styles.primary, busy && styles.disabled]}
              onPress={() => createMutation.mutate()}
              disabled={busy}
            >
              {createMutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Save snag</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {isLoading ? <ActivityIndicator color="#4a026f" style={styles.loader} /> : null}
        {!isLoading && snags.length === 0 ? (
          <Text style={styles.empty}>No snags in this filter.</Text>
        ) : null}

        {snags.map((item) => {
          const open = selected?.id === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              onPress={() => {
                setSelectedId(open ? null : item.id);
                setFixNotes('');
                setAfterUri(null);
              }}
            >
              <View style={styles.cardTop}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={[styles.badge, { color: statusColor(item.status) }]}>{snagStatusLabel(item.status)}</Text>
              </View>
              <Text style={styles.meta}>
                {snagPriorityLabel(item.priority)}
                {item.location ? ` · ${item.location}` : ''}
                {item.project_name ? ` · ${item.project_name}` : ''}
              </Text>
              {item.description ? <Text style={styles.body}>{item.description}</Text> : null}
              {item.before_photo_url ? <Image source={{ uri: item.before_photo_url }} style={styles.preview} /> : null}
              {open ? (
                <View>
                  {item.assigned_to_name ? <Text style={styles.meta}>Assigned to {item.assigned_to_name}</Text> : null}
                  {item.after_photo_url ? (
                    <View>
                      <Text style={styles.label}>After</Text>
                      <Image source={{ uri: item.after_photo_url }} style={styles.preview} />
                    </View>
                  ) : null}
                  {item.fix_notes ? <Text style={styles.body}>Fix notes: {item.fix_notes}</Text> : null}
                  {item.status === 'open' ? (
                    <TouchableOpacity
                      style={styles.secondary}
                      onPress={() => startMutation.mutate(item.id)}
                      disabled={busy}
                    >
                      <Text style={styles.secondaryText}>Start work</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.status === 'open' || item.status === 'in_progress' ? (
                    <View>
                      <Text style={styles.label}>Fix notes</Text>
                      <TextInput
                        style={[styles.input, styles.multiline]}
                        placeholder="What you did"
                        placeholderTextColor="#897c98"
                        value={fixNotes}
                        onChangeText={setFixNotes}
                        multiline
                      />
                      <View style={styles.row}>
                        <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('camera').then(setAfterUri)} disabled={busy}>
                          <Text style={styles.secondaryText}>After photo</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.secondary} onPress={() => void pickPhoto('library').then(setAfterUri)} disabled={busy}>
                          <Text style={styles.secondaryText}>Choose after</Text>
                        </TouchableOpacity>
                      </View>
                      {afterUri ? <Image source={{ uri: afterUri }} style={styles.preview} /> : null}
                      <TouchableOpacity
                        style={[styles.primary, busy && styles.disabled]}
                        onPress={() => fixMutation.mutate(item.id)}
                        disabled={busy}
                      >
                        <Text style={styles.primaryText}>Mark fixed</Text>
                      </TouchableOpacity>
                    </View>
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
  content: { padding: 16, paddingBottom: 40 },
  lead: { color: '#3d2a4d', fontSize: 15, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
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
  label: { marginTop: 10, marginBottom: 6, color: '#3d2a4d', fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(74,2,111,0.2)',
    borderRadius: 10,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#2b1f39',
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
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
  preview: { width: 120, height: 90, borderRadius: 8, marginTop: 8 },
  empty: { color: '#5d5568', marginTop: 16 },
  loader: { marginTop: 20 },
  disabled: { opacity: 0.6 },
});
