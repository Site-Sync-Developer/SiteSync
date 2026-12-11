import AsyncStorage from '@react-native-async-storage/async-storage';

export type FitDeclarationState = {
  fit: boolean;
  noInjury: boolean;
  notFatigued: boolean;
  savedAt: string;
};

const fitKey = (userId: string) => `@sitesync/fit_declaration/${userId}`;

export async function getFitDeclaration(userId: string): Promise<FitDeclarationState | null> {
  const raw = await AsyncStorage.getItem(fitKey(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FitDeclarationState;
  } catch {
    return null;
  }
}

export async function setFitDeclaration(userId: string, value: FitDeclarationState): Promise<void> {
  await AsyncStorage.setItem(fitKey(userId), JSON.stringify(value));
}
