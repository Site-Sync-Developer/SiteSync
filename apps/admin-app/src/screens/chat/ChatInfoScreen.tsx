import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { chatService, usersService, useAuthContext, formatChatPresence } from '@sitesync/shared';
import type { User } from '@sitesync/shared';
import type { ChatStackParamList } from '../../navigation/ChatStack';

type Route = RouteProp<ChatStackParamList, 'ChatInfo'>;

function fullName(u: User | undefined): string {
  return u ? `${u.first_name} ${u.last_name}`.trim() || u.email : 'Unknown user';
}

function roleLabel(role?: string): string {
  if (!role) return '';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function Avatar({ user, size, group }: { user?: User | null; size: number; group?: boolean }) {
  const radius = size / 2;
  if (group) {
    return (
      <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: radius }]}>
        <Ionicons name="people" size={size * 0.45} color="#4a026f" />
      </View>
    );
  }
  if (user?.photo_url) {
    return (
      <Image
        source={{ uri: user.photo_url }}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: '#ddd' }}
      />
    );
  }
  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || '?'
    : '?';
  return (
    <View style={[styles.avatarFallback, { width: size, height: size, borderRadius: radius }]}>
      <Text style={{ fontSize: size * 0.36, fontWeight: '700', color: '#4a026f' }}>{initials}</Text>
    </View>
  );
}

export function ChatInfoScreen() {
  const { conversationId, title: routeTitle } = useRoute<Route>().params;
  const { user: me } = useAuthContext();

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['chat', 'conversations', me?.id ?? ''],
    queryFn: () => chatService.getConversations(),
    enabled: Boolean(me?.id),
  });
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersService.getAll(),
  });

  const conv = conversations.find((c) => c.id === conversationId);
  const usersById = useMemo(() => {
    const m: Record<string, User> = {};
    for (const u of users) m[u.id] = u;
    return m;
  }, [users]);

  if (isLoading && !conv) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#4a026f" />
      </View>
    );
  }

  const participantIds = conv?.participants ?? [];
  const others = participantIds.filter((id) => id !== me?.id);
  const isGroup =
    Boolean(conv?.name) ||
    conv?.type === 'project_group' ||
    conv?.type === 'company_group' ||
    conv?.type === 'toolbox' ||
    others.length > 1;
  const other = !isGroup ? usersById[others[0]] : undefined;

  const kind =
    conv?.type === 'project_group'
      ? 'Project group'
      : conv?.type === 'company_group' || conv?.type === 'toolbox'
        ? 'Company group'
        : 'Group';

  const title = isGroup
    ? conv?.name || (conv?.type === 'toolbox' ? 'Company Chat' : routeTitle) || 'Group'
    : other
      ? fullName(other)
      : routeTitle ?? 'Chat';

  const members = participantIds
    .map((id) => ({ id, user: usersById[id] }))
    .sort((a, b) => {
      if (a.id === me?.id) return -1;
      if (b.id === me?.id) return 1;
      return fullName(a.user).localeCompare(fullName(b.user));
    });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Avatar user={other} size={110} group={isGroup} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>
          {isGroup
            ? `${kind} · ${participantIds.length} participant${participantIds.length === 1 ? '' : 's'}`
            : formatChatPresence(other?.last_login_at)}
        </Text>
      </View>

      {!isGroup && other ? (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Email</Text>
          <Text style={styles.cardValue}>{other.email}</Text>
          <View style={styles.divider} />
          <Text style={styles.cardLabel}>Role</Text>
          <Text style={styles.cardValue}>{roleLabel(other.role)}</Text>
        </View>
      ) : null}

      {isGroup ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {participantIds.length} participant{participantIds.length === 1 ? '' : 's'}
          </Text>
          {members.map(({ id, user }, i) => (
            <View key={id} style={[styles.memberRow, i > 0 && styles.memberBorder]}>
              <Avatar user={user} size={44} />
              <View style={styles.memberText}>
                <Text style={styles.memberName} numberOfLines={1}>
                  {id === me?.id ? 'You' : fullName(user)}
                </Text>
                <Text style={styles.memberSub} numberOfLines={1}>
                  {user ? roleLabel(user.role) : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f2eef6' },
  content: { paddingBottom: 40 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', paddingVertical: 28, backgroundColor: '#fff', marginBottom: 12 },
  avatarFallback: { backgroundColor: '#e3d9ee', alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 14, fontSize: 22, fontWeight: '700', color: '#20313d', paddingHorizontal: 20, textAlign: 'center' },
  subtitle: { marginTop: 4, fontSize: 14, color: '#667781' },
  card: { backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12 },
  cardLabel: { fontSize: 12, color: '#667781', marginBottom: 2 },
  cardValue: { fontSize: 16, color: '#20313d', marginBottom: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#d9dee2', marginVertical: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#4a026f', marginBottom: 6 },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  memberBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e2e7eb' },
  memberText: { flex: 1, marginLeft: 12 },
  memberName: { fontSize: 16, fontWeight: '600', color: '#20313d' },
  memberSub: { fontSize: 13, color: '#667781', marginTop: 1 },
});
