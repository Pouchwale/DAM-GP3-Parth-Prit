import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadBatch } from '../lib/batch';
import { queryClient } from '../lib/query';
import { loadQueue } from '../lib/queue';
import { registerSessionEnd, SessionRuntime } from '../lib/runtime';
import { loadSession, useSession } from '../lib/session';
import { colors, fontFiles } from '../theme';

void SplashScreen.preventAutoHideAsync();
registerSessionEnd();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const [storesLoaded, setStoresLoaded] = useState(false);
  const session = useSession();

  useEffect(() => {
    // Each loader falls back to empty state on its own errors, so the app always opens.
    void Promise.allSettled([loadSession(), loadBatch(), loadQueue()]).then(() => setStoresLoaded(true));
  }, []);

  const ready = (fontsLoaded || !!fontError) && storesLoaded && session.ready;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const hasServer = !!session.serverUrl;
  const signedIn = hasServer && !!session.token && !!session.user;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.white }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <SessionRuntime />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.white } }}>
            <Stack.Protected guard={signedIn} redirectTo={hasServer ? '/login' : '/setup'}>
              <Stack.Screen name="index" />
              <Stack.Screen name="scan-setup" />
              <Stack.Screen name="scan" />
              <Stack.Screen name="upload" />
              <Stack.Screen name="queue" />
              <Stack.Screen name="review/index" />
              <Stack.Screen name="review/[id]" />
              <Stack.Screen name="search" />
              <Stack.Screen name="document/[id]" />
              <Stack.Screen name="settings" />
            </Stack.Protected>
            <Stack.Protected guard={hasServer && !signedIn} redirectTo={signedIn ? '/' : '/setup'}>
              <Stack.Screen name="login" />
            </Stack.Protected>
            <Stack.Screen name="setup" />
          </Stack>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
