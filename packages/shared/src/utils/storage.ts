import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@sitesync/token';
const USER_KEY = '@sitesync/user';
const ACTIVE_COMPANY_KEY = '@sitesync/active_company_id';
const ACTIVE_PROJECT_KEY = '@sitesync/active_project_id';
const REQUIRE_SUPERVISOR_PROJECT_PICK_KEY = '@sitesync/require_supervisor_project_pick';

const memory = new Map<string, string | null>();
const loaded = new Set<string>();
const inflight = new Map<string, Promise<string | null>>();

type ProjectGate = { projectId: string | null; requiresPick: boolean };
type ProjectGateListener = (gate: ProjectGate) => void;
const projectGateListeners = new Set<ProjectGateListener>();

function remember(key: string, value: string | null) {
  memory.set(key, value);
  loaded.add(key);
}

async function readCached(key: string): Promise<string | null> {
  if (loaded.has(key)) return memory.get(key) ?? null;
  const pending = inflight.get(key);
  if (pending) return pending;
  const promise = AsyncStorage.getItem(key)
    .then((value) => {
      remember(key, value);
      return value;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

async function writeCached(key: string, value: string | null): Promise<void> {
  remember(key, value);
  if (value == null) await AsyncStorage.removeItem(key);
  else await AsyncStorage.setItem(key, value);
}

function emitProjectGate() {
  void Promise.all([
    readCached(ACTIVE_PROJECT_KEY),
    readCached(REQUIRE_SUPERVISOR_PROJECT_PICK_KEY),
  ]).then(([projectId, rawPick]) => {
    const gate: ProjectGate = { projectId, requiresPick: rawPick === '1' };
    projectGateListeners.forEach((listener) => listener(gate));
  });
}

/** Notifies when the supervisor project gate changes, so navigators do not poll storage. */
export function subscribeSupervisorProjectGate(listener: ProjectGateListener): () => void {
  projectGateListeners.add(listener);
  return () => {
    projectGateListeners.delete(listener);
  };
}

export async function getStoredToken(): Promise<string | null> {
  return readCached(TOKEN_KEY);
}

export async function setStoredToken(token: string): Promise<void> {
  await writeCached(TOKEN_KEY, token);
}

export async function removeStoredToken(): Promise<void> {
  await writeCached(TOKEN_KEY, null);
}

export async function getStoredUser(): Promise<string | null> {
  return readCached(USER_KEY);
}

export async function setStoredUser(userJson: string): Promise<void> {
  await writeCached(USER_KEY, userJson);
}

export async function removeStoredUser(): Promise<void> {
  await writeCached(USER_KEY, null);
}

export async function getStoredActiveCompanyId(): Promise<string | null> {
  return readCached(ACTIVE_COMPANY_KEY);
}

export async function setStoredActiveCompanyId(id: string | null): Promise<void> {
  const current = await readCached(ACTIVE_COMPANY_KEY);
  if (current === id) return;
  await writeCached(ACTIVE_COMPANY_KEY, id);
}

export async function getStoredActiveProjectId(): Promise<string | null> {
  return readCached(ACTIVE_PROJECT_KEY);
}

export async function setStoredActiveProjectId(id: string | null): Promise<void> {
  const current = await readCached(ACTIVE_PROJECT_KEY);
  if (current === id) return;
  await writeCached(ACTIVE_PROJECT_KEY, id);
  emitProjectGate();
}

export async function getRequiresSupervisorProjectPick(): Promise<boolean> {
  const raw = await readCached(REQUIRE_SUPERVISOR_PROJECT_PICK_KEY);
  return raw === '1';
}

export async function setRequiresSupervisorProjectPick(required: boolean): Promise<void> {
  const current = (await readCached(REQUIRE_SUPERVISOR_PROJECT_PICK_KEY)) === '1';
  if (current === required) return;
  await writeCached(REQUIRE_SUPERVISOR_PROJECT_PICK_KEY, required ? '1' : null);
  emitProjectGate();
}

export async function clearAuth(): Promise<void> {
  remember(TOKEN_KEY, null);
  remember(USER_KEY, null);
  remember(ACTIVE_COMPANY_KEY, null);
  remember(ACTIVE_PROJECT_KEY, null);
  remember(REQUIRE_SUPERVISOR_PROJECT_PICK_KEY, null);
  await AsyncStorage.multiRemove([
    TOKEN_KEY,
    USER_KEY,
    ACTIVE_COMPANY_KEY,
    ACTIVE_PROJECT_KEY,
    REQUIRE_SUPERVISOR_PROJECT_PICK_KEY,
  ]);
  emitProjectGate();
}
