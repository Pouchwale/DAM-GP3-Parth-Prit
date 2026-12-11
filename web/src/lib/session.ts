/**
 * The signed-in session, kept in localStorage so it survives a browser restart (SPEC: one sign-in
 * per device, valid 30 days or until revoked). The API is the authority: any 401 clears it.
 */
import { loginResponse, type LoginResponse } from '@dam/shared';

const KEY = 'dam.session';
type Listener = (s: LoginResponse | null) => void;
const listeners = new Set<Listener>();

function read(): LoginResponse | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = loginResponse.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    if (new Date(parsed.data.expires_at).getTime() <= Date.now()) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

let current: LoginResponse | null = read();

export const session = {
  get: () => current,
  token: () => current?.token ?? null,
  set(next: LoginResponse | null) {
    current = next;
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    listeners.forEach((l) => l(next));
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Another tab signed in or out.
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    current = read();
    listeners.forEach((l) => l(current));
  }
});
