/**
 * Where the server is and who is signed in. Server address in AsyncStorage, token in
 * expo-secure-store (Android keystore), the signed-in user cached so the role is known offline.
 * One API client for the whole app reads from here.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, createApiClient, type Health, type User, user as userSchema } from '@dam/shared';
import * as SecureStore from 'expo-secure-store';
import { createStore, useStore } from './store';

const SERVER_KEY = 'dam.server';
const USER_KEY = 'dam.user';
const TOKEN_KEY = 'dam.token';

export interface Session {
  ready: boolean;
  serverUrl: string | null;
  token: string | null;
  user: User | null;
}

export const sessionStore = createStore<Session>({ ready: false, serverUrl: null, token: null, user: null });

export function useSession(): Session {
  return useStore(sessionStore);
}

/** Things to run when the session ends (clear caches, wipe the queue). Registered at start-up. */
const endHandlers = new Set<(reason: 'logout' | 'expired') => void | Promise<void>>();
export function onSessionEnd(handler: (reason: 'logout' | 'expired') => void | Promise<void>) {
  endHandlers.add(handler);
  return () => endHandlers.delete(handler);
}

/** Upload of a 50 MB file over office WiFi can take minutes; everything else should answer fast. */
const JSON_TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

/**
 * fetch with a time limit. A dead server on the LAN can leave a socket hanging for a long time;
 * a timeout is reported as a network failure so screens show "Cannot reach the server".
 */
const fetchWithTimeout: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const outer = init?.signal;
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener('abort', onAbort);
  }
  const ms = init?.body instanceof FormData ? UPLOAD_TIMEOUT_MS : JSON_TIMEOUT_MS;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) throw new TypeError('Network request timed out');
    throw err;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onAbort);
  }
};

export const api = createApiClient({
  baseUrl: () => sessionStore.get().serverUrl ?? '',
  getToken: () => sessionStore.get().token,
  onUnauthorized: () => {
    void endSession('expired');
  },
  fetch: fetchWithTimeout,
});

/** Headers for image requests (expo-image sends them with the GET). */
export function authHeaders(): Record<string, string> {
  const token = sessionStore.get().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Absolute URL on the configured server for an API path such as /api/v1/documents/5/image. */
export function serverUrlFor(path: string): string {
  return api.resolveUrl(path);
}

/**
 * Server address built into the bundle (EXPO_PUBLIC_SERVER_URL, read by Expo when it bundles), used
 * until a person saves another one in Setup or Settings. Lets a build for one office, or a dev run
 * in Expo Go, open straight at Sign in.
 */
const DEFAULT_SERVER = normaliseServerUrl(process.env.EXPO_PUBLIC_SERVER_URL ?? '');

export async function loadSession(): Promise<void> {
  const [serverUrl, userJson, token] = await Promise.all([
    AsyncStorage.getItem(SERVER_KEY),
    AsyncStorage.getItem(USER_KEY),
    SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
  ]);
  let cachedUser: User | null = null;
  if (userJson) {
    try {
      const parsed = userSchema.safeParse(JSON.parse(userJson));
      if (parsed.success) cachedUser = parsed.data;
    } catch {
      cachedUser = null;
    }
  }
  sessionStore.set({
    ready: true,
    serverUrl: serverUrl ?? DEFAULT_SERVER,
    token: token && cachedUser ? token : null,
    user: token && cachedUser ? cachedUser : null,
  });
}

/** Refreshes name and role from the server; keeps the cached user when the server is unreachable. */
export async function refreshMe(): Promise<void> {
  if (!sessionStore.get().token) return;
  try {
    const me = await api.auth.me();
    await AsyncStorage.setItem(USER_KEY, JSON.stringify(me));
    sessionStore.set((s) => ({ ...s, user: me }));
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    // Network errors: stay signed in with the cached user. 401 is handled by onUnauthorized.
  }
}

/**
 * Accepts what a person typed or what the QR code holds ("192.168.10.10:8000",
 * "http://192.168.10.10:8000/downloads") and returns the origin, or null when it is not an address.
 */
export function normaliseServerUrl(input: string): string | null {
  let text = input.trim();
  if (!text) return null;
  if (!/^https?:\/\//i.test(text)) text = `http://${text}`;
  const m = /^(https?):\/\/([^/\s?#]+)/i.exec(text);
  if (!m) return null;
  const host = m[2]!;
  if (!/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host) && !/^\[[0-9a-fA-F:]+\](:\d{1,5})?$/.test(host)) return null;
  return `${m[1]!.toLowerCase()}://${host}`;
}

/** GET /health on a server that is not saved yet. Throws ApiError with a message people can act on. */
export async function testServer(url: string): Promise<Health> {
  const probe = createApiClient({ baseUrl: () => url, getToken: () => null, fetch: fetchWithTimeout });
  return probe.health();
}

export async function saveServer(url: string): Promise<void> {
  const current = sessionStore.get();
  await AsyncStorage.setItem(SERVER_KEY, url);
  if (current.serverUrl && current.serverUrl !== url && current.token) {
    // A token belongs to one server; a new address means signing in again.
    await endSession('logout');
  }
  sessionStore.set((s) => ({ ...s, serverUrl: url }));
}

export async function login(username: string, password: string): Promise<User> {
  const res = await api.auth.login({ username: username.trim(), password, device: 'Android app' });
  await SecureStore.setItemAsync(TOKEN_KEY, res.token);
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(res.user));
  sessionStore.set((s) => ({ ...s, token: res.token, user: res.user }));
  return res.user;
}

let ending = false;

/** Clears the token and the cached user. 'logout' also revokes the token on the server. */
export async function endSession(reason: 'logout' | 'expired'): Promise<void> {
  if (ending) return;
  ending = true;
  try {
    if (reason === 'logout' && sessionStore.get().token) {
      // Best effort: if the server is unreachable the token still leaves this phone.
      await api.auth.logout().catch(() => undefined);
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(USER_KEY);
    for (const handler of endHandlers) await handler(reason);
    sessionStore.set((s) => ({ ...s, token: null, user: null }));
  } finally {
    ending = false;
  }
}
