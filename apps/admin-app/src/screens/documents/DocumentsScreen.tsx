import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { documentService } from '@sitesync/shared';
import type { DocumentWithOwner } from '@sitesync/shared';

const TYPE_LABELS: Record<string, string> = {
  cscs: 'CSCS card',
  health_safety: 'Health & Safety',
  insurance: 'Insurance',
  cpp: 'CPP',
  rams: 'RAMS',
};

function expiryInfo(expiry?: string) {
  if (!expiry) return { text: 'No expiry', color: '#707173' };
  const days = Math.ceil((new Date(expiry).getTime() - Date.now()) / 86400000);
  const date = expiry.slice(0, 10);
  if (days < 0) return { text: `Expired ${date}`, color: '#b91c1c' };
  if (days <= 30) return { text: `Expires ${date} (${days}d)`, color: '#b45309' };
  return { text: `Expires ${date}`, color: '#166534' };
}

export function DocumentsScreen() {
  const queryClient = useQueryClient();
  const { data = [], isLoading, isRefetching, refetch, error } = useQuery({
    queryKey: ['documents'],
    queryFn: () => documentService.getAll(),
  });

  const verifyMutation = useMutation({
    mutationFn: (d: DocumentWithOwner) => documentService.update(d.id, { verified: !d.verified }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['documents'] }),
    onError: () => Alert.alert('Documents', 'Could not update document'),
  });

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#4a026f" />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={data}
      keyExtractor={(d) => d.id}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        <Text style={styles.subtitle}>
          {error ? 'Failed to load documents.' : `Verify documents, track expiry (${data.length})`}
        </Text>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>No documents have been uploaded yet.</Text>
      }
      renderItem={({ item }) => {
        const exp = expiryInfo(item.expiry_date);
        return (
          <View style={styles.item}>
            <View style={styles.header}>
              <Text style={styles.name}>{item.name}</Text>
              <View style={[styles.badge, item.verified && styles.badgeDone]}>
                <Text style={[styles.badgeText, item.verified && styles.badgeTextDone]}>
                  {item.verified ? 'Verified' : 'Unverified'}
                </Text>
              </View>
            </View>
            <Text style={styles.sub}>
              {TYPE_LABELS[item.type] ?? item.type} · {item.user_name || item.user_email}
            </Text>
            <Text style={[styles.sub, { color: exp.color }]}>{exp.text}</Text>
            <View style={styles.row}>
              <TouchableOpacity style={styles.btnOutline} onPress={() => void Linking.openURL(item.url)}>
                <Text style={styles.btnOutlineText}>View</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.btn}
                disabled={verifyMutation.isPending}
                onPress={() => verifyMutation.mutate(item)}
              >
                <Text style={styles.btnText}>{item.verified ? 'Unverify' : 'Verify'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 16, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  subtitle: { fontSize: 14, color: '#707173', marginBottom: 12 },
  empty: { color: '#707173', textAlign: 'center', marginTop: 24 },
  item: {
    backgroundColor: '#fff',
    padding: 16,
    marginBottom: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: 15, fontWeight: '600', color: '#4a026f', flex: 1 },
  sub: { fontSize: 12, color: '#707173', marginTop: 4 },
  badge: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeDone: { backgroundColor: '#dcfce7' },
  badgeText: { fontSize: 11, fontWeight: '600', color: '#b45309' },
  badgeTextDone: { color: '#166534' },
  row: { flexDirection: 'row', marginTop: 12 },
  btn: { backgroundColor: '#4a026f', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8 },
  btnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  btnOutline: {
    borderWidth: 1,
    borderColor: '#4a026f',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginRight: 8,
  },
  btnOutlineText: { color: '#4a026f', fontSize: 13, fontWeight: '600' },
});
