import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  createScanSession,
  getActiveScanSession,
  getScanSession,
  listInventory,
  markScanAnalysisFailed,
  markScanAnalyzing,
  saveScanAnalysis,
} from '@/src/db/inventoryRepository';
import { buildReviewProposals } from '@/src/domain/reconcile';
import { AnalyzeApiError, analyzeScan } from '@/src/services/analyzeClient';
import { deleteOwnedPhoto, normalizeAndStorePhoto } from '@/src/services/photoStore';
import { getApiToken } from '@/src/services/tokenStore';
import { AppButton, Card } from '@/src/ui/components';
import { colors } from '@/src/ui/theme';

export default function ScanScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { retry } = useLocalSearchParams<{ retry?: string }>();
  const retryStarted = useRef(false);
  const pendingChecked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('사진을 준비해 주세요.');
  const [error, setError] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const performAnalysis = useCallback(
    async (scanId: string) => {
      setBusy(true);
      setError(null);
      try {
        const session = await getScanSession(db, scanId);
        if (!session) throw new Error('스캔 정보를 찾을 수 없습니다.');
        setPreviewUri(session.photoUri);
        const token = await getApiToken();
        if (!token) {
          await markScanAnalysisFailed(db, scanId, 'AUTH_NOT_CONFIGURED');
          router.push('/setup');
          throw new Error('분석 서버 연결을 먼저 설정해 주세요.');
        }
        setStage('냉장고 속 재료를 살펴보고 있어요…');
        await markScanAnalyzing(db, scanId);
        const response = await analyzeScan({
          scanId,
          photoUri: session.photoUri,
          token,
          capturedAt: session.createdAt,
        });
        setStage('바뀐 재고를 비교하고 있어요…');
        const inventory = await listInventory(db);
        const proposals = buildReviewProposals(scanId, response.detections, inventory);
        await saveScanAnalysis(db, response, proposals);
        router.replace({ pathname: '/review/[scanId]', params: { scanId } });
      } catch (caught) {
        const code = caught instanceof AnalyzeApiError ? caught.code : 'ANALYSIS_FAILED';
        await markScanAnalysisFailed(db, scanId, code).catch(() => undefined);
        setError(caught instanceof Error ? caught.message : '분석하지 못했습니다.');
        setStage('사진은 안전하게 보관했어요. 다시 시도할 수 있습니다.');
      } finally {
        setBusy(false);
      }
    },
    [db, router],
  );

  const processAsset = useCallback(
    async (asset: ImagePicker.ImagePickerAsset) => {
      setBusy(true);
      setError(null);
      setStage('사진을 앱에 안전하게 저장하고 있어요…');
      const existing = await getActiveScanSession(db);
      if (existing) {
        setBusy(false);
        Alert.alert('진행 중인 스캔이 있어요', '먼저 기존 스캔을 검토하거나 버려 주세요.');
        return;
      }

      const scanId = randomUUID();
      let ownedUri: string | null = null;
      try {
        ownedUri = await normalizeAndStorePhoto(asset, scanId);
        setPreviewUri(ownedUri);
        await createScanSession(db, scanId, ownedUri);
      } catch (caught) {
        if (ownedUri) deleteOwnedPhoto(ownedUri);
        setError(caught instanceof Error ? caught.message : '사진을 준비하지 못했습니다.');
        setBusy(false);
        return;
      }
      await performAnalysis(scanId);
    },
    [db, performAnalysis],
  );

  useEffect(() => {
    if (!retry || retryStarted.current) return;
    retryStarted.current = true;
    void performAnalysis(retry);
  }, [performAnalysis, retry]);

  useEffect(() => {
    if (Platform.OS !== 'android' || retry || pendingChecked.current) return;
    pendingChecked.current = true;
    void ImagePicker.getPendingResultAsync().then((result) => {
      if (result && 'assets' in result && result.assets?.[0]) {
        void processAsset(result.assets[0]);
      }
    });
  }, [processAsset, retry]);

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('카메라 권한이 필요해요', '설정에서 카메라 접근을 허용한 뒤 다시 시도해 주세요.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) await processAsset(result.assets[0]);
  };

  const choosePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('사진 권한이 필요해요', '설정에서 사진 접근을 허용한 뒤 다시 시도해 주세요.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) await processAsset(result.assets[0]);
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View>
          <Text style={styles.title}>문을 열고 전체가 보이게 찍어 주세요.</Text>
          <Text style={styles.body}>흔들리지 않게 한 장이면 충분해요. 분석 결과는 바로 재고에 반영되지 않습니다.</Text>
        </View>

        <Card style={styles.previewCard}>
          {previewUri ? (
            <Image source={{ uri: previewUri }} resizeMode="cover" style={styles.preview} />
          ) : (
            <View style={styles.placeholder}>
              <Text style={styles.placeholderIcon}>▦</Text>
              <Text style={styles.placeholderText}>냉장고 사진 미리보기</Text>
            </View>
          )}
          <Text style={styles.stage}>{stage}</Text>
        </Card>

        {error && (
          <Card style={styles.errorCard}>
            <Text style={styles.errorTitle}>분석을 마치지 못했어요</Text>
            <Text style={styles.errorBody}>{error}</Text>
          </Card>
        )}

        {retry ? (
          <AppButton label={busy ? '분석 중…' : '다시 분석'} disabled={busy} onPress={() => void performAnalysis(retry)} />
        ) : (
          <View style={styles.actions}>
            <AppButton label={busy ? '준비 중…' : '카메라로 촬영'} disabled={busy} onPress={() => void takePhoto()} />
            <AppButton label="사진에서 선택" tone="secondary" disabled={busy} onPress={() => void choosePhoto()} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: 20, paddingBottom: 40, gap: 18 },
  title: { color: colors.ink, fontSize: 26, lineHeight: 34, fontWeight: '900' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 9 },
  previewCard: { padding: 10 },
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, backgroundColor: colors.border },
  placeholder: {
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
  },
  placeholderIcon: { color: colors.primary, fontSize: 54, fontWeight: '300' },
  placeholderText: { color: colors.primary, fontWeight: '700', marginTop: 8 },
  stage: { color: colors.muted, textAlign: 'center', lineHeight: 21, padding: 12, paddingBottom: 5 },
  errorCard: { backgroundColor: colors.dangerSoft },
  errorTitle: { color: colors.danger, fontWeight: '800', fontSize: 17 },
  errorBody: { color: colors.danger, lineHeight: 21, marginTop: 6 },
  actions: { gap: 10 },
});

