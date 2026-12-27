import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { Space } from '@/constants/theme';
import { friendly, server } from '@/utils/server';

/** Where Google returns after someone signs in. */
export function SignInLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!code) return;
    server.auth.exchangeCodeForSession(code).then(
      ({ error }) => (error ? setProblem(friendly(error.message)) : router.replace('/friends')),
      (e) => setProblem(friendly(String(e)))
    );
  }, [code]);
  const text = code ? problem : 'Sign-in did not finish. Go back and try again.';
  return (
    <View style={styles.page}>
      <Text>{text ?? 'Signing you in…'}</Text>
      {text && <Button label="Back to Friends" onPress={() => router.replace('/friends')} />}
    </View>
  );
}

const styles = StyleSheet.create({ page: { padding: Space.md, gap: Space.md } });
