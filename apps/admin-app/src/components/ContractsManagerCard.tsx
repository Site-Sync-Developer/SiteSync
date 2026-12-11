import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { companiesService, hasCapability, useAuthContext, useCompanyContext } from '@sitesync/shared';

function messageOf(err: unknown): string {
  const apiMessage = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
  if (apiMessage) return apiMessage;
  if (err instanceof Error) return err.message;
  return 'Could not save the Contracts Manager';
}

/** Company setting for the inbox that receives material lists. */
export function ContractsManagerCard() {
  const { user } = useAuthContext();
  const { activeCompanyId } = useCompanyContext();
  const queryClient = useQueryClient();
  const canEdit = hasCapability(user?.role, 'manage_companies');
  const { data: company } = useQuery({
    queryKey: ['company', activeCompanyId],
    queryFn: () => companiesService.getById(activeCompanyId!),
    enabled: Boolean(activeCompanyId) && canEdit,
  });
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    setEmail(company?.contracts_manager_email ?? '');
    setName(company?.contracts_manager_name ?? '');
  }, [company?.contracts_manager_email, company?.contracts_manager_name]);

  const saveMutation = useMutation({
    mutationFn: () =>
      companiesService.updateSettings(activeCompanyId!, {
        contracts_manager_email: email.trim() || null,
        contracts_manager_name: name.trim() || null,
      }),
    onSuccess: async (saved) => {
      setEmail(saved.contracts_manager_email ?? '');
      setName(saved.contracts_manager_name ?? '');
      await queryClient.invalidateQueries({ queryKey: ['company', activeCompanyId] });
      await queryClient.invalidateQueries({ queryKey: ['companies'] });
      Alert.alert('Saved', 'Material lists will be emailed to this Contracts Manager.');
    },
    onError: (err: unknown) => Alert.alert('Could not save', messageOf(err)),
  });

  if (!canEdit || !activeCompanyId) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Contracts Manager</Text>
      <Text style={styles.help}>
        Material lists are emailed here. Leave the email blank to send them to active company admins instead.
      </Text>
      <TextInput
        style={styles.input}
        placeholder="Name (optional)"
        placeholderTextColor="#897c98"
        value={name}
        onChangeText={setName}
      />
      <TextInput
        style={styles.input}
        placeholder="contracts.manager@company.com"
        placeholderTextColor="#897c98"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TouchableOpacity
        style={[styles.button, saveMutation.isPending && styles.buttonDisabled]}
        onPress={() => saveMutation.mutate()}
        disabled={saveMutation.isPending}
      >
        {saveMutation.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save recipient</Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e6dcf0',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#4a026f' },
  help: { color: '#5c5168', fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#d9d0e2',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#fff',
    color: '#222',
  },
  button: { backgroundColor: '#4a026f', borderRadius: 8, padding: 12, alignItems: 'center' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontWeight: '700' },
});
