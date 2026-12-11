/** Sign in with the same username and password as the web dashboard. */
import { loginRequest } from '@dam/shared';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View, type TextInputInstance } from 'react-native';
import { Button } from '../components/Button';
import { TextField } from '../components/Field';
import { BottomBar, ScreenHeader } from '../components/Layout';
import { Banner } from '../components/States';
import { Note } from '../components/Text';
import { errorMessage } from '../lib/query';
import { login, useSession } from '../lib/session';
import { caps, colors } from '../theme';

export default function LoginScreen() {
  const { serverUrl } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  async function onSubmit() {
    const parsed = loginRequest.safeParse({ username, password });
    if (!parsed.success) {
      const next: { username?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'username' || key === 'password') next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setFailure(null);
    setBusy(true);
    try {
      await login(parsed.data.username, parsed.data.password);
      router.replace('/');
    } catch (err) {
      setFailure(errorMessage(err));
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.white }} behavior="height">
      <ScreenHeader colour="pink" eyebrow="Invoice DAM" title={'Sign in'} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Note>Use the same username and password as the web dashboard. You stay signed in on this phone for 30 days.</Note>
        <TextField
          label="Username"
          value={username}
          onChangeText={setUsername}
          error={errors.username}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
        />
        {failure ? <Banner tone="pink" title="Not signed in" message={failure} icon="alert" /> : null}
        <View style={{ gap: 4 }}>
          <Text style={caps(11, colors.fg2)}>Server</Text>
          <Text style={{ fontFamily: 'Mulish_700Bold', fontSize: 14, color: colors.ink }}>{serverUrl}</Text>
          <Button title="Change server" variant="ghost" onPress={() => router.push('/setup')} style={{ alignSelf: 'flex-start' }} />
        </View>
      </ScrollView>
      <BottomBar>
        <Button title="Sign in" onPress={() => void onSubmit()} loading={busy} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}
