import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { CSCS_REVISION_DISCLAIMER } from '@sitesync/shared';

export function errorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const data = (err as { response?: { data?: { error?: string } } }).response?.data;
    if (data?.error) return data.error;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export function TrainingDisclaimer() {
  return (
    <View style={styles.disclaimer}>
      <Text style={styles.disclaimerText}>{CSCS_REVISION_DISCLAIMER}</Text>
    </View>
  );
}

export function ProgressTrack({ value }: { value: number }) {
  const width = `${Math.max(0, Math.min(100, value))}%` as const;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width }]} />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.primary, disabled && styles.disabled, pressed && !disabled && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disclaimer: {
    backgroundColor: '#fff8e8',
    borderColor: '#e6d3a1',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  disclaimerText: { color: '#6d5416', fontSize: 13, lineHeight: 18 },
  track: { height: 8, borderRadius: 99, backgroundColor: '#eadff3', overflow: 'hidden' },
  fill: { height: 8, backgroundColor: '#4a026f' },
  primary: {
    backgroundColor: '#4a026f',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.9 },
});

export const cscsStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '700', color: '#4a026f', marginBottom: 6 },
  body: { fontSize: 15, color: '#444', lineHeight: 22 },
  muted: { fontSize: 13, color: '#707173', lineHeight: 18 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e8e8e8',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#333' },
  error: { color: '#b71c1c', marginBottom: 10, lineHeight: 20 },
});
