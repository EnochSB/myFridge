import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkApiHealth, getApiUrl } from '@/src/services/analyzeClient';
import { clearApiToken, getApiToken, saveApiToken } from '@/src/services/tokenStore';
import { AppButton, Card } from '@/src/ui/components';
import { colors } from '@/src/ui/theme';

const LOCAL_DEMO_TOKEN = 'demo-myfridge-token';

export default function SetupScreen() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [configured, setConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [connectionResult, setConnectionResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    void getApiToken().then((current) => setConfigured(Boolean(current)));
  }, []);

  const save = async (value = token) => {
    setBusy(true);
    try {
      await saveApiToken(value);
      setConfigured(true);
      setToken('');
      Alert.alert('연결 정보를 저장했어요', '이제 냉장고 사진을 분석할 수 있습니다.', [
        { text: '확인', onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert('저장하지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    await clearApiToken();
    setConfigured(false);
    setToken('');
  };

  const checkConnection = async () => {
    setChecking(true);
    setConnectionResult(null);
    try {
      const result = await checkApiHealth();
      setConnectionResult({ ok: true, message: `${result.apiUrl} 연결 성공` });
    } catch (error) {
      setConnectionResult({
        ok: false,
        message: error instanceof Error ? error.message : '서버에 연결할 수 없습니다.',
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>분석 서버를 연결해요.</Text>
        <Text style={styles.body}>토큰은 운영체제의 안전 저장소에 보관되며 앱 로그나 SQLite에 기록하지 않습니다.</Text>

        <Card style={styles.serverCard}>
          <Text style={styles.label}>현재 API 주소</Text>
          <Text selectable style={styles.url}>{getApiUrl()}</Text>
          <Text style={styles.status}>{configured ? '● 토큰 저장됨' : '○ 토큰 없음'}</Text>
          <AppButton
            label={checking ? '연결 확인 중…' : '서버 연결 테스트'}
            tone="secondary"
            disabled={checking}
            onPress={() => void checkConnection()}
            style={styles.connectionButton}
          />
          {connectionResult && (
            <Text style={connectionResult.ok ? styles.connectionOk : styles.connectionError}>
              {connectionResult.message}
            </Text>
          )}
        </Card>

        <Card>
          <Text style={styles.label}>Bearer 토큰</Text>
          <TextInput
            accessibilityLabel="API 토큰"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="토큰 입력"
            placeholderTextColor={colors.disabled}
            secureTextEntry
            value={token}
            onChangeText={setToken}
            style={styles.input}
          />
          <AppButton label="토큰 저장" disabled={busy || !token.trim()} onPress={() => void save()} />
        </Card>

        <Card style={styles.demoCard}>
          <Text style={styles.demoTitle}>로컬 fixture 데모</Text>
          <Text style={styles.demoBody}>로컬 FastAPI의 기본 개발 토큰을 사용합니다. 배포 환경에서는 이 버튼을 제거하세요.</Text>
          <AppButton
            label="로컬 데모 토큰 사용"
            tone="secondary"
            disabled={busy}
            onPress={() => void save(LOCAL_DEMO_TOKEN)}
          />
        </Card>

        {configured && (
          <AppButton label="저장된 토큰 삭제" tone="danger" disabled={busy} onPress={() => void clear()} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: 20, paddingBottom: 42, gap: 16 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '900' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  serverCard: { backgroundColor: colors.primarySoft },
  label: { color: colors.ink, fontSize: 14, fontWeight: '800', marginBottom: 8 },
  url: { color: colors.primary, fontFamily: 'monospace', lineHeight: 20 },
  status: { color: colors.primary, fontWeight: '800', marginTop: 12 },
  connectionButton: { marginTop: 12 },
  connectionOk: { color: colors.primary, fontWeight: '700', marginTop: 10 },
  connectionError: { color: colors.danger, fontWeight: '700', lineHeight: 20, marginTop: 10 },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    marginBottom: 12,
    backgroundColor: '#FAFBF9',
    color: colors.ink,
  },
  demoCard: { backgroundColor: '#FFF8E7' },
  demoTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  demoBody: { color: colors.muted, lineHeight: 21, marginVertical: 8 },
});
