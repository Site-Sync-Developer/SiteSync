import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsService, ramsService, useAuthContext } from '@sitesync/shared';
import type { ProjectRams } from '@sitesync/shared';
import { RamsSignOffModal, type RamsPrompt } from '../../components/RamsSignOffModal';

function messageOf(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const data = (err as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export function RamsScreen() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [pending, setPending] = useState<RamsPrompt | null>(null);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });

  const activeProjectId = projectId ?? projects[0]?.id ?? null;

  const { data: pack, isLoading } = useQuery({
    queryKey: ['rams', activeProjectId],
    queryFn: () => ramsService.list(activeProjectId!),
    enabled: Boolean(activeProjectId),
  });

  const sign = useMutation({
    mutationFn: async (payload: { signerName: string; signatureData: string | null }) => {
      if (!pending) throw new Error('No RAMS selected');
      return ramsService.sign(pending.id, {
        signer_name: payload.signerName,
        signature_data: payload.signatureData,
      });
    },
    onSuccess: async () => {
      setPending(null);
      await queryClient.invalidateQueries({ queryKey: ['rams'] });
      Alert.alert('Signed', 'Your RAMS sign-off has been recorded.');
    },
    onError: (err) => Alert.alert('Could not sign RAMS', messageOf(err)),
  });

  const openSign = (rams: ProjectRams) => {
    setPending({
      id: rams.id,
      title: rams.title,
      version: rams.version,
      documentUrl: rams.document_url,
      summaryText: rams.summary_text,
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.lead}>Review the RAMS for your job and sign the latest version before clocking in.</Text>
      <View style={styles.chips}>
        {projects.map((project) => {
          const on = project.id === activeProjectId;
          return (
            <Pressable key={project.id} style={[styles.chip, on && styles.chipOn]} onPress={() => setProjectId(project.id)}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{project.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {isLoading ? <ActivityIndicator color="#4a026f" /> : null}
      {!isLoading && (pack?.rams.length ?? 0) === 0 ? (
        <Text style={styles.empty}>No active RAMS on this job. Clock-in is not blocked.</Text>
      ) : null}
      {(pack?.rams ?? []).map((rams) => (
        <View key={rams.id} style={styles.card}>
          <Text style={styles.title}>{rams.title}</Text>
          <Text style={styles.meta}>Version {rams.version}</Text>
          {rams.summary_text ? <Text style={styles.summary}>{rams.summary_text}</Text> : null}
          <Text style={rams.signed_by_me ? styles.signed : styles.unsigned}>
            {rams.signed_by_me ? 'You have signed this version' : 'Not signed'}
          </Text>
          {!rams.signed_by_me ? (
            <Pressable style={styles.btn} onPress={() => openSign(rams)}>
              <Text style={styles.btnText}>Read & sign</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
      <RamsSignOffModal
        visible={pending != null}
        rams={pending}
        defaultName={`${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim()}
        submitting={sign.isPending}
        confirmLabel="Sign RAMS"
        onClose={() => {
          if (!sign.isPending) setPending(null);
        }}
        onConfirm={(payload) => sign.mutate(payload)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  lead: { fontSize: 14, color: '#707173', lineHeight: 20, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: '#d8c8e4', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#fff' },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontWeight: '600', fontSize: 12 },
  chipTextOn: { color: '#fff' },
  empty: { color: '#8a8096' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#eadff3' },
  title: { fontSize: 16, fontWeight: '700', color: '#4a026f' },
  meta: { color: '#707173', marginTop: 2 },
  summary: { marginTop: 8, color: '#333', lineHeight: 20 },
  signed: { marginTop: 8, color: '#2e7d32', fontWeight: '700' },
  unsigned: { marginTop: 8, color: '#ef6c00', fontWeight: '700' },
  btn: { marginTop: 12, backgroundColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700' },
});
