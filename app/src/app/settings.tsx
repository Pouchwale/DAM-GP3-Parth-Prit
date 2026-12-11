/** Settings: server address, account, app version, local queue. */
import { formatBytes, ROLE_LABEL } from '@dam/shared';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ScreenHeader } from '../components/Layout';
import { InfoRow } from '../components/Rows';
import { clearQueue, QUEUE_MAX_FILES, usageOf, useQueue } from '../lib/queue';
import { endSession, useSession } from '../lib/session';
import { caps, colors } from '../theme';

export default function SettingsScreen() {
  const session = useSession();
  const queue = useQueue();
  const usage = usageOf(queue.items);
  const pending = queue.items.filter((i) => i.status !== 'uploaded').length;
  const [signingOut, setSigningOut] = useState(false);

  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '—';
  const build = Application.nativeBuildVersion;

  function signOut() {
    Alert.alert(
      'Sign out?',
      pending
        ? `${pending} document(s) have not reached the server yet. Signing out deletes them from this phone.`
        : 'You will need your password to sign in again.',
      [
        { text: 'Stay signed in', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            setSigningOut(true);
            void endSession('logout').finally(() => setSigningOut(false));
          },
        },
      ],
    );
  }

  function confirmClear() {
    Alert.alert(
      'Clear local queue?',
      pending
        ? `${pending} document(s) have not reached the server and will be deleted from this phone. This cannot be undone.`
        : 'This removes the upload history from this phone.',
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clearQueue() },
      ],
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.white }}>
      <ScreenHeader colour="pink" back eyebrow="Invoice DAM" title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
        <Card shadow={colors.blue} gap={4}>
          <Text style={caps(11, colors.fg2)}>Server</Text>
          <InfoRow label="Address" value={session.serverUrl ?? '—'} last />
          <Button title="Change server" variant="secondary" size="md" onPress={() => router.push('/setup')} />
        </Card>

        <Card shadow={colors.pink} gap={4}>
          <Text style={caps(11, colors.fg2)}>Account</Text>
          <InfoRow label="Name" value={session.user?.display_name ?? '—'} />
          <InfoRow label="Username" value={session.user?.username ?? '—'} />
          <InfoRow label="Role" value={session.user ? ROLE_LABEL[session.user.role] : '—'} last />
          <Button title="Sign out" variant="secondary" size="md" loading={signingOut} onPress={signOut} />
        </Card>

        <Card shadow={usage.warn ? colors.pink : colors.ink} gap={4}>
          <Text style={caps(11, colors.fg2)}>Upload queue on this phone</Text>
          <InfoRow label="Waiting" value={`${pending} document${pending === 1 ? '' : 's'}`} />
          <InfoRow label="Space used" value={`${usage.files} of ${QUEUE_MAX_FILES} files · ${formatBytes(usage.bytes)} of 1 GB`} last />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Open queue" variant="secondary" size="md" grow onPress={() => router.push('/queue')} />
            <Button title="Clear local queue" variant="secondary" size="md" grow disabled={queue.items.length === 0} onPress={confirmClear} />
          </View>
        </Card>

        <Card shadow={colors.yellow} gap={4}>
          <Text style={caps(11, colors.fg2)}>App</Text>
          <InfoRow label="Version" value={build ? `${version} (${build})` : version} />
          <InfoRow label="Package" value={Application.applicationId ?? 'com.pouchwale.invoicedam'} last />
        </Card>
      </ScrollView>
    </View>
  );
}
