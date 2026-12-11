/**
 * Things that run for the whole signed-in session: refresh the user, own the upload queue, retry
 * uploads (on start, foreground, network change and every 30 s), clear caches on sign-out.
 */
import { qk } from '@dam/shared';
import { Image } from 'expo-image';
import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { bindFocusManager, queryClient } from './query';
import { claimQueue, clearQueue, onUploaded, processQueue } from './queue';
import { onSessionEnd, refreshMe, useSession } from './session';

const RETRY_EVERY_MS = 30_000;

let registered = false;

/** Called once at start-up. */
export function registerSessionEnd(): void {
  if (registered) return;
  registered = true;
  onSessionEnd(async (reason) => {
    queryClient.clear();
    await Image.clearDiskCache().catch(() => false);
    await Image.clearMemoryCache().catch(() => false);
    // SPEC: logout wipes the local queue. An expired session keeps it for the next sign-in.
    if (reason === 'logout') await clearQueue();
  });
}

export function SessionRuntime() {
  const { user, token } = useSession();
  const signedIn = !!user && !!token;
  const username = user?.username;

  useEffect(() => bindFocusManager(), []);

  useEffect(() => {
    if (!signedIn || !username) return;
    void refreshMe();
    void claimQueue(username).then(() => processQueue());

    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void processQueue();
    });
    let net: { remove: () => void } | null = null;
    try {
      net = Network.addNetworkStateListener((s) => {
        if (s.isConnected) void processQueue();
      });
    } catch {
      net = null;
    }
    const timer = setInterval(() => void processQueue(), RETRY_EVERY_MS);
    const off = onUploaded(() => {
      void queryClient.invalidateQueries({ queryKey: qk.searchAll });
      void queryClient.invalidateQueries({ queryKey: qk.review });
    });
    return () => {
      app.remove();
      net?.remove();
      clearInterval(timer);
      off();
    };
  }, [signedIn, username]);

  return null;
}
