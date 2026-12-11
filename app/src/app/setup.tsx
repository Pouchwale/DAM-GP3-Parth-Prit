/** Server setup: scan the QR code from the dashboard's Downloads page or type the address. */
import type { Health } from '@dam/shared';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { TextField } from '../components/Field';
import { BottomBar, goBack, ScreenHeader } from '../components/Layout';
import { Banner } from '../components/States';
import { Heading, Note } from '../components/Text';
import { errorMessage } from '../lib/query';
import { normaliseServerUrl, saveServer, testServer, useSession } from '../lib/session';
import { caps, colors, radius, text } from '../theme';

type Check = { state: 'idle' } | { state: 'testing' } | { state: 'ok'; url: string; health: Health } | { state: 'error'; message: string };

export default function SetupScreen() {
  const session = useSession();
  const signedIn = !!session.token && !!session.user;
  const [address, setAddress] = useState(session.serverUrl ?? '');
  const [scanning, setScanning] = useState(false);
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const [saving, setSaving] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const lastScan = useRef<string | null>(null);

  async function runTest(raw: string): Promise<{ url: string; health: Health } | null> {
    const url = normaliseServerUrl(raw);
    if (!url) {
      setCheck({ state: 'error', message: 'Enter the address shown on the dashboard, like http://192.168.10.10:8000' });
      return null;
    }
    setAddress(url);
    setCheck({ state: 'testing' });
    try {
      const health = await testServer(url);
      setCheck({ state: 'ok', url, health });
      return { url, health };
    } catch (err) {
      setCheck({ state: 'error', message: errorMessage(err) });
      return null;
    }
  }

  async function openScanner() {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setCheck({ state: 'error', message: 'Camera permission is off. Type the address instead, or allow the camera in Android settings.' });
        return;
      }
    }
    lastScan.current = null;
    setScanning(true);
  }

  function onScanned(data: string) {
    if (lastScan.current === data) return;
    lastScan.current = data;
    setScanning(false);
    void runTest(data);
  }

  async function onSave() {
    setSaving(true);
    try {
      const ok = check.state === 'ok' && check.url === normaliseServerUrl(address) ? check : await runTest(address);
      if (!ok) return;
      const sameServer = ok.url === session.serverUrl;
      await saveServer(ok.url);
      if (signedIn && sameServer) goBack();
      else router.replace('/login');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.white }} behavior="height">
      <ScreenHeader
        colour="pink"
        eyebrow={session.serverUrl ? 'Settings · Server address' : 'First run · Server address'}
        title={'Connect to\nthe server'}
        back={session.serverUrl ? true : undefined}
      />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Note>
          Open the dashboard on the office PC, go to Downloads, and scan the QR code. Or type the address shown there.
        </Note>

        {scanning ? (
          <Card shadow={colors.pink} padding={0} gap={0} style={{ overflow: 'hidden' }}>
            <CameraView
              style={{ height: 300, borderTopLeftRadius: radius.md - 2, borderTopRightRadius: radius.md - 2 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => onScanned(data)}
            />
            <View style={{ padding: 12, gap: 10, borderTopWidth: 2, borderColor: colors.ink }}>
              <Text style={caps(11)}>Point the camera at the QR code</Text>
              <Button title="Cancel" variant="secondary" size="md" onPress={() => setScanning(false)} />
            </View>
          </Card>
        ) : (
          <Button title="Scan the QR code" icon="qr" variant="yellow" onPress={() => void openScanner()} />
        )}

        <TextField
          label="Server address"
          value={address}
          onChangeText={(t) => {
            setAddress(t);
            if (check.state !== 'testing') setCheck({ state: 'idle' });
          }}
          placeholder="http://192.168.10.10:8000"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          onSubmitEditing={() => void runTest(address)}
        />

        {check.state === 'testing' ? <Banner title="Testing…" message="Asking the server if it is there." icon="refresh" /> : null}
        {check.state === 'error' ? <Banner tone="pink" title="Not connected" message={check.message} icon="wifiOff" /> : null}
        {check.state === 'ok' ? (
          <Card shadow={colors.blue} gap={6}>
            <Heading size={20}>Server found</Heading>
            <Text style={text.body}>{check.url}</Text>
            <Text style={text.note}>
              {check.health.worker.ok ? 'Reading worker is running.' : 'Reading worker is not running; uploads will wait on the server.'}{' '}
              {check.health.ollama.ok ? 'AI model is ready.' : 'AI model is not reachable yet.'}
            </Text>
          </Card>
        ) : null}
      </ScrollView>
      <BottomBar>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Test" variant="secondary" onPress={() => void runTest(address)} disabled={!address.trim() || check.state === 'testing'} />
          <Button
            title={check.state === 'ok' ? 'Save and continue' : 'Test and save'}
            grow
            onPress={() => void onSave()}
            loading={saving}
            disabled={!address.trim()}
          />
        </View>
      </BottomBar>
    </KeyboardAvoidingView>
  );
}
