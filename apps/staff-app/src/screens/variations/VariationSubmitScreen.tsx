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
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import {
  projectsService,
  serializeSignature,
  uploadsService,
  useAuthContext,
  variationsService,
  type SignatureStroke,
} from '@sitesync/shared';
import type { StaffVariationsStackParamList } from '../../navigation/VariationsStack';
import { SignaturePad } from './SignaturePad';

type ScreenRoute = RouteProp<StaffVariationsStackParamList, 'VariationSubmit'>;

function errorText(err: unknown, fallback: string): string {
  if (typeof err === 'object' && err && 'response' in err) {
    const message = (err as { response?: { data?: { error?: unknown } } }).response?.data?.error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function jobLabel(name: string, jobNumber?: string | null): string {
  return jobNumber ? `${jobNumber} · ${name}` : name;
}

export function VariationSubmitScreen() {
  const navigation = useNavigation();
  const route = useRoute<ScreenRoute>();
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const presetId = route.params?.projectId;

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsService.getAll(),
  });

  const [projectId, setProjectId] = useState(presetId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructedBy, setInstructedBy] = useState('');
  const [hours, setHours] = useState('');
  const [materials, setMaterials] = useState('');
  const [estimate, setEstimate] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [signerName, setSignerName] = useState('');
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [padSize, setPadSize] = useState({ width: 320, height: 160 });
  const [signing, setSigning] = useState(false);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Sign in again to submit');
      if (!projectId) throw new Error('Choose the job');
      if (!title.trim() || !description.trim()) throw new Error('Add a title and description');
      const labourHours = parseOptionalNumber(hours, 'Labour hours');
      const estimatedValue = parseOptionalNumber(estimate, 'Estimated cost');
      const uploaded = await Promise.all(
        photoUris.map((uri, index) =>
          uploadsService.uploadChatAttachment({
            uri,
            name: `variation-${Date.now()}-${index + 1}.jpg`,
            type: 'image/jpeg',
          })
        )
      );
      const signature =
        strokes.length > 0 ? serializeSignature(strokes, padSize.width, padSize.height) : null;
      return variationsService.create({
        project_id: projectId,
        title: title.trim(),
        description: description.trim(),
        instructed_by: instructedBy.trim() || null,
        labour_hours: labourHours,
        materials_summary: materials.trim() || null,
        estimated_value: estimatedValue,
        photo_urls: uploaded,
        client_signer_name: signerName.trim() || null,
        client_signature_data: signature,
      });
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['variations'] });
      Alert.alert(
        'Sent to the office',
        `${created.variation_number} is with the manager app for pricing.`
      );
      navigation.goBack();
    },
    onError: (err) => Alert.alert('Could not submit', errorText(err, 'Try again in a moment.')),
  });

  const addPhotos = async (source: 'library' | 'camera') => {
    if (photoUris.length >= 8) {
      Alert.alert('Photo limit', 'You can attach up to 8 photos.');
      return;
    }
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera needed', 'Allow camera access to photograph the extra work.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setPhotoUris((prev) => [...prev, res.assets[0].uri].slice(0, 8));
      }
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos needed', 'Allow photo access to attach site pictures.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.85,
      selectionLimit: 8 - photoUris.length,
    });
    if (!res.canceled && res.assets.length > 0) {
      setPhotoUris((prev) => [...prev, ...res.assets.map((asset) => asset.uri).filter(Boolean)].slice(0, 8));
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        scrollEnabled={!signing}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.lead}>
          Log extra work while you are on site. The office is notified straight away so it can be priced and invoiced.
        </Text>

        <Text style={styles.label}>Job</Text>
        {projects.length === 0 ? (
          <Text style={styles.empty}>No jobs are assigned to you yet.</Text>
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
          placeholder="Extra kerb, daywork, additional making good"
          placeholderTextColor="#897c98"
          value={title}
          onChangeText={setTitle}
        />
        <Text style={styles.label}>What was done</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="Describe the extra work"
          placeholderTextColor="#897c98"
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <Text style={styles.label}>Who instructed it</Text>
        <TextInput
          style={styles.input}
          placeholder="Client or clerk of works"
          placeholderTextColor="#897c98"
          value={instructedBy}
          onChangeText={setInstructedBy}
        />
        <Text style={styles.label}>Labour hours</Text>
        <TextInput
          style={styles.input}
          placeholder="Optional"
          placeholderTextColor="#897c98"
          value={hours}
          onChangeText={setHours}
          keyboardType="decimal-pad"
        />
        <Text style={styles.label}>Materials used</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="Optional"
          placeholderTextColor="#897c98"
          value={materials}
          onChangeText={setMaterials}
          multiline
        />
        <Text style={styles.label}>Estimated cost (£)</Text>
        <TextInput
          style={styles.input}
          placeholder="Optional"
          placeholderTextColor="#897c98"
          value={estimate}
          onChangeText={setEstimate}
          keyboardType="decimal-pad"
        />

        <Text style={styles.label}>Site photos</Text>
        <View style={styles.row}>
          <TouchableOpacity style={styles.secondary} onPress={() => void addPhotos('camera')} disabled={submitMutation.isPending}>
            <Text style={styles.secondaryText}>Take photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondary} onPress={() => void addPhotos('library')} disabled={submitMutation.isPending}>
            <Text style={styles.secondaryText}>Choose photos</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.previewRow}>
          {photoUris.map((uri) => (
            <TouchableOpacity key={uri} onPress={() => setPhotoUris((prev) => prev.filter((item) => item !== uri))}>
              <Image source={{ uri }} style={styles.preview} />
              <Text style={styles.removePhoto}>Remove</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Client or site manager</Text>
        <TextInput
          style={styles.input}
          placeholder="Name, if they are signing"
          placeholderTextColor="#897c98"
          value={signerName}
          onChangeText={setSignerName}
        />
        <Text style={styles.label}>Signature</Text>
        <SignaturePad
          strokes={strokes}
          onChange={setStrokes}
          onDrawingChange={setSigning}
          onSize={setPadSize}
        />
        {strokes.length > 0 ? (
          <TouchableOpacity onPress={() => setStrokes([])}>
            <Text style={styles.clear}>Clear signature</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.hint}>Optional. A signature records that the extra was instructed on site.</Text>
        )}

        <TouchableOpacity
          style={[styles.button, submitMutation.isPending && styles.buttonDisabled]}
          onPress={() => submitMutation.mutate()}
          disabled={submitMutation.isPending}
        >
          {submitMutation.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Submit variation</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function parseOptionalNumber(raw: string, label: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be zero or more`);
  }
  return value;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingBottom: 40 },
  lead: { fontSize: 14, color: '#5c4a6e', lineHeight: 20, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: '#4a026f', marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#d9d0e3',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#fff',
    color: '#1c1028',
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    borderWidth: 1,
    borderColor: '#c6b4d3',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#4a026f', borderColor: '#4a026f' },
  chipText: { color: '#4a026f', fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  empty: { color: '#707173', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  secondary: {
    borderWidth: 1,
    borderColor: '#4a026f',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  secondaryText: { color: '#4a026f', fontWeight: '600' },
  previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  preview: { width: 72, height: 72, borderRadius: 8, backgroundColor: '#ddd' },
  removePhoto: { fontSize: 11, color: '#8b1e3f', textAlign: 'center', marginTop: 2 },
  hint: { color: '#707173', fontSize: 12, marginTop: 6 },
  clear: { color: '#4a026f', fontWeight: '700', marginTop: 8 },
  button: {
    backgroundColor: '#4a026f',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
