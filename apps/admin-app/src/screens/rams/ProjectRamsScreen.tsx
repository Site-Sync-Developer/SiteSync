import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { ramsService, uploadsService } from '@sitesync/shared';
import type { ProjectRams } from '@sitesync/shared';
import type { ProjectsStackParamList } from '../../navigation/ProjectsStack';

type Route = RouteProp<ProjectsStackParamList, 'ProjectRams'>;

function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const data = (err as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export function ProjectRamsScreen() {
  const { projectId, projectName } = useRoute<Route>().params;
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [requireSignOff, setRequireSignOff] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['rams', projectId],
    queryFn: () => ramsService.list(projectId),
  });

  const save = useMutation({
    mutationFn: (payload: { id?: string; bump: boolean; require?: boolean; title?: string }) =>
      ramsService.save({
        id: payload.id,
        project_id: projectId,
        title: (payload.title ?? title).trim(),
        summary_text: summary.trim() || null,
        document_url: documentUrl.trim() || null,
        require_sign_off_before_clock_in: payload.require ?? requireSignOff,
        bump_version: payload.bump,
        is_active: true,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rams', projectId] });
      setTitle('');
      setSummary('');
      setDocumentUrl('');
      setEditingId(null);
      setRequireSignOff(true);
      Alert.alert('Saved', 'RAMS is live for this job. A new version must be signed again.');
    },
    onError: (err) => Alert.alert('Could not save RAMS', errorMessage(err)),
  });

  const toggleRequire = useMutation({
    mutationFn: (rams: ProjectRams) =>
      ramsService.save({
        id: rams.id,
        project_id: projectId,
        title: rams.title,
        require_sign_off_before_clock_in: !rams.require_sign_off_before_clock_in,
        bump_version: false,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rams', projectId] }),
    onError: (err) => Alert.alert('Could not update RAMS', errorMessage(err)),
  });

  const pickFile = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    setUploading(true);
    try {
      const url = await uploadsService.uploadDocument({
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType || 'application/octet-stream',
      });
      setDocumentUrl(url);
    } catch (err) {
      Alert.alert('Upload failed', errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const beginEdit = (rams: ProjectRams) => {
    setEditingId(rams.id);
    setTitle(rams.title);
    setSummary(rams.summary_text ?? '');
    setDocumentUrl(rams.document_url ?? '');
    setRequireSignOff(rams.require_sign_off_before_clock_in);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>
        {projectName}. Upload or link the RAMS site managers need, and see who has signed the latest version.
      </Text>

      <View style={styles.form}>
        <Text style={styles.formTitle}>{editingId ? 'Upload a new version' : 'Add RAMS'}</Text>
        <TextInput style={styles.input} placeholder="Title" placeholderTextColor="#9a8aa6" value={title} onChangeText={setTitle} />
        <TextInput
          style={[styles.input, styles.summary]}
          placeholder="Summary for workers to read in the app"
          placeholderTextColor="#9a8aa6"
          value={summary}
          onChangeText={setSummary}
          multiline
        />
        <TextInput
          style={styles.input}
          placeholder="Document URL (or upload)"
          placeholderTextColor="#9a8aa6"
          value={documentUrl}
          onChangeText={setDocumentUrl}
          autoCapitalize="none"
        />
        <Pressable style={styles.secondary} onPress={() => void pickFile()} disabled={uploading}>
          <Text style={styles.secondaryText}>{uploading ? 'Uploading…' : 'Upload file'}</Text>
        </Pressable>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Require sign-off before clock-in</Text>
          <Switch value={requireSignOff} onValueChange={setRequireSignOff} trackColor={{ true: '#4a026f' }} />
        </View>
        <Pressable
          style={[styles.primary, (!title.trim() || save.isPending) && styles.off]}
          disabled={!title.trim() || save.isPending}
          onPress={() => save.mutate({ id: editingId ?? undefined, bump: true })}
        >
          <Text style={styles.primaryText}>{save.isPending ? 'Saving…' : editingId ? 'Publish new version' : 'Publish RAMS'}</Text>
        </Pressable>
        {editingId ? (
          <Pressable onPress={() => { setEditingId(null); setTitle(''); setSummary(''); setDocumentUrl(''); }}>
            <Text style={styles.cancel}>Cancel edit</Text>
          </Pressable>
        ) : null}
      </View>

      {isLoading ? <ActivityIndicator color="#4a026f" style={{ marginTop: 16 }} /> : null}
      {(data?.rams ?? []).map((rams) => {
        const signed = rams.sign_offs ?? [];
        const unsigned = rams.unsigned_users ?? [];
        return (
          <View key={rams.id} style={styles.card}>
            <Text style={styles.cardTitle}>{rams.title}</Text>
            <Text style={styles.meta}>Version {rams.version} · {rams.require_sign_off_before_clock_in ? 'Blocks clock-in' : 'Sign-off optional'}</Text>
            {rams.document_url ? <Text style={styles.link} numberOfLines={1}>{rams.document_url}</Text> : null}
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Require sign-off</Text>
              <Switch
                value={rams.require_sign_off_before_clock_in}
                onValueChange={() => toggleRequire.mutate(rams)}
                trackColor={{ true: '#4a026f' }}
              />
            </View>
            <Text style={styles.rosterTitle}>Signed ({signed.length})</Text>
            {signed.length === 0 ? <Text style={styles.empty}>Nobody yet.</Text> : null}
            {signed.map((row) => (
              <Text key={row.id} style={styles.person}>
                {(row.user ? `${row.user.first_name} ${row.user.last_name}` : row.signer_name).trim()} · {new Date(row.signed_at).toLocaleString()}
              </Text>
            ))}
            <Text style={styles.rosterTitle}>Not signed ({unsigned.length})</Text>
            {unsigned.length === 0 ? <Text style={styles.empty}>Everyone assigned has signed.</Text> : null}
            {unsigned.map((person) => (
              <Text key={person.id} style={styles.unsigned}>
                {person.first_name} {person.last_name}
              </Text>
            ))}
            <Pressable style={styles.secondary} onPress={() => beginEdit(rams)}>
              <Text style={styles.secondaryText}>Update this RAMS</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 40 },
  lead: { color: '#5c5368', lineHeight: 20, marginBottom: 12 },
  form: { backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#eadff3' },
  formTitle: { fontWeight: '700', color: '#4a026f', marginBottom: 8, fontSize: 16 },
  input: {
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 8,
    color: '#2b1f39',
  },
  summary: { minHeight: 80, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8 },
  switchLabel: { flex: 1, color: '#333', marginRight: 8 },
  primary: { backgroundColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 4 },
  primaryText: { color: '#fff', fontWeight: '700' },
  off: { opacity: 0.5 },
  secondary: { borderWidth: 1, borderColor: '#4a026f', borderRadius: 8, padding: 10, alignItems: 'center', marginBottom: 8 },
  secondaryText: { color: '#4a026f', fontWeight: '700' },
  cancel: { color: '#5c5368', textAlign: 'center', marginTop: 8 },
  card: { marginTop: 14, backgroundColor: '#fff', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#eadff3' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#4a026f' },
  meta: { color: '#707173', marginTop: 4 },
  link: { color: '#4a026f', marginTop: 6 },
  rosterTitle: { marginTop: 12, fontWeight: '700', color: '#2b1f39' },
  empty: { color: '#8a8096', marginTop: 4 },
  person: { color: '#2e7d32', marginTop: 4 },
  unsigned: { color: '#c62828', marginTop: 4 },
});
