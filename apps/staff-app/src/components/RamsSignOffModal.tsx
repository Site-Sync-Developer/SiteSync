import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SignaturePad } from './SignaturePad';

export type RamsPrompt = {
  id: string;
  title: string;
  version: number;
  documentUrl?: string | null;
  summaryText?: string | null;
};

export function RamsSignOffModal({
  visible,
  rams,
  defaultName,
  submitting,
  confirmLabel = 'Sign RAMS & Clock In',
  onClose,
  onConfirm,
}: {
  visible: boolean;
  rams: RamsPrompt | null;
  defaultName: string;
  submitting: boolean;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (payload: { signerName: string; signatureData: string | null }) => void;
}) {
  const [read, setRead] = useState(false);
  const [name, setName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [padKey, setPadKey] = useState(0);

  const openFor = rams?.id;
  React.useEffect(() => {
    if (!visible || !openFor) return;
    setRead(false);
    setName(defaultName);
    setSignature(null);
    setPadKey((k) => k + 1);
  }, [visible, openFor, defaultName]);

  if (!rams) return null;

  const canSubmit = read && name.trim().length >= 2 && !submitting;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.kicker}>RAMS sign-off required</Text>
            <Text style={styles.title}>{rams.title}</Text>
            <Text style={styles.version}>Version {rams.version}</Text>
            <Text style={styles.summary}>
              {rams.summaryText?.trim()
                ? rams.summaryText
                : 'Read the risk assessment and method statement for this job before you clock in.'}
            </Text>
            {rams.documentUrl ? (
              <Pressable style={styles.linkBtn} onPress={() => void Linking.openURL(rams.documentUrl!)}>
                <Text style={styles.linkText}>Open RAMS document</Text>
              </Pressable>
            ) : null}

            <Pressable style={styles.check} onPress={() => setRead((v) => !v)}>
              <Text style={styles.checkMark}>{read ? '☑' : '☐'}</Text>
              <Text style={styles.checkText}>I have read this RAMS and will follow the controls</Text>
            </Pressable>

            <Text style={styles.label}>Full name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Type your name"
              placeholderTextColor="#9a8aa6"
              autoCapitalize="words"
            />

            <View style={styles.signHead}>
              <Text style={styles.label}>Signature</Text>
              <Pressable
                onPress={() => {
                  setSignature(null);
                  setPadKey((k) => k + 1);
                }}
              >
                <Text style={styles.clear}>Clear</Text>
              </Pressable>
            </View>
            <SignaturePad key={padKey} onChange={setSignature} />
            <Text style={styles.hint}>Sign with your finger, or rely on your typed name.</Text>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable style={styles.cancel} onPress={onClose} disabled={submitting}>
              <Text style={styles.cancelText}>Not now</Text>
            </Pressable>
            <Pressable
              style={[styles.confirm, !canSubmit && styles.confirmOff]}
              disabled={!canSubmit}
              onPress={() => onConfirm({ signerName: name.trim(), signatureData: signature })}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(30, 10, 40, 0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: '#f7f4fa',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  content: { padding: 20, paddingBottom: 12 },
  kicker: { color: '#8a4b12', fontSize: 12, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  title: { fontSize: 22, fontWeight: '700', color: '#4a026f', marginTop: 6 },
  version: { color: '#707173', marginTop: 2, marginBottom: 12 },
  summary: { fontSize: 15, lineHeight: 22, color: '#333' },
  linkBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  linkText: { color: '#4a026f', fontWeight: '700' },
  check: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 18 },
  checkMark: { fontSize: 20, marginRight: 10, color: '#4a026f' },
  checkText: { flex: 1, fontSize: 15, lineHeight: 22, color: '#333' },
  label: { marginTop: 16, marginBottom: 6, fontSize: 13, fontWeight: '700', color: '#4a026f' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0d6ea',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: '#2b1f39',
  },
  signHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  clear: { color: '#4a026f', fontWeight: '600', marginBottom: 6 },
  hint: { marginTop: 8, color: '#8a8096', fontSize: 12 },
  actions: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#eadff3',
    backgroundColor: '#fff',
  },
  cancel: { paddingVertical: 14, paddingHorizontal: 12, justifyContent: 'center' },
  cancelText: { color: '#5c5368', fontWeight: '600' },
  confirm: {
    flex: 1,
    backgroundColor: '#4a026f',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  confirmOff: { opacity: 0.45 },
  confirmText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
});
