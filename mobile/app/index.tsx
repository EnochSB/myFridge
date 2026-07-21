import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  discardScan,
  getActiveScanSession,
  listInventory,
  manualAddInventoryItem,
  setInventoryQuantity,
} from '@/src/db/inventoryRepository';
import type { InventoryItem, ScanSession, UnitKind } from '@/src/domain/types';
import { deleteOwnedPhoto } from '@/src/services/photoStore';
import { getApiToken } from '@/src/services/tokenStore';
import { AppButton, Card, SectionTitle } from '@/src/ui/components';
import { colors } from '@/src/ui/theme';

const recognizedKeys: Record<string, string> = {
  계란: 'egg',
  달걀: 'egg',
  우유: 'milk',
  대파: 'green_onion',
};

function localFoodKey(name: string) {
  const normalized = name.trim().toLocaleLowerCase('ko-KR');
  return recognizedKeys[normalized] ?? `manual:${normalized.replace(/\s+/g, '_')}`;
}

function activeActionLabel(session: ScanSession) {
  if (session.state === 'awaiting_review' || session.state === 'apply_failed') return '검토 계속하기';
  if (session.state === 'analysis_failed') return '분석 다시 시도';
  return '스캔 상태 확인';
}

export default function HomeScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [activeScan, setActiveScan] = useState<ScanSession | null>(null);
  const [hasToken, setHasToken] = useState(true);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitKind, setUnitKind] = useState<UnitKind>('count');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [nextItems, nextScan, token] = await Promise.all([
      listInventory(db),
      getActiveScanSession(db),
      getApiToken(),
    ]);
    setItems(nextItems);
    setActiveScan(nextScan);
    setHasToken(Boolean(token));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void refresh().catch((error) =>
        Alert.alert('불러오지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.'),
      );
    }, [refresh]),
  );

  const addManually = async () => {
    const parsedQuantity = Number(quantity);
    if (!name.trim() || !Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      Alert.alert('입력 확인', '식재료 이름과 0 이상의 정수 수량을 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await manualAddInventoryItem(db, {
        foodKey: localFoodKey(name),
        displayName: name.trim(),
        quantity: parsedQuantity,
        unitKind,
      });
      setName('');
      setQuantity('1');
      await refresh();
    } catch (error) {
      Alert.alert('추가하지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const updateQuantity = async (item: InventoryItem, nextQuantity: number) => {
    try {
      await setInventoryQuantity(db, item.id, nextQuantity);
      await refresh();
    } catch (error) {
      Alert.alert('수정하지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.');
    }
  };

  const continueScan = () => {
    if (!activeScan) return;
    if (activeScan.state === 'awaiting_review' || activeScan.state === 'apply_failed') {
      router.push({ pathname: '/review/[scanId]', params: { scanId: activeScan.id } });
      return;
    }
    router.push({ pathname: '/scan', params: { retry: activeScan.id } });
  };

  const confirmDiscard = () => {
    if (!activeScan) return;
    Alert.alert('이 스캔을 버릴까요?', '분석 결과와 임시 사진이 삭제됩니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '버리기',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await discardScan(db, activeScan.id);
            deleteOwnedPhoto(activeScan.photoUri);
            await refresh();
          })().catch((error) =>
            Alert.alert('버리지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.'),
          );
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>오늘의 냉장고</Text>
          <Text style={styles.heroTitle}>있는 재료를 보고,{`\n`}필요한 것만 채워요.</Text>
          <Text style={styles.heroBody}>사진 분석은 제안만 만들고, 확인한 변경만 재고에 반영됩니다.</Text>
        </View>

        {!hasToken && (
          <Card style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>분석 서버 연결이 필요해요</Text>
            <Text style={styles.noticeBody}>데모 토큰을 안전 저장소에 등록하면 사진 분석을 시작할 수 있습니다.</Text>
            <AppButton label="연결 설정" compact onPress={() => router.push('/setup')} />
          </Card>
        )}

        {activeScan && (
          <Card style={styles.activeCard}>
            <Text style={styles.activeLabel}>진행 중인 스캔</Text>
            <Text style={styles.activeTitle}>
              {activeScan.state === 'analysis_failed'
                ? '분석을 다시 시도할 수 있어요'
                : activeScan.state === 'apply_failed'
                  ? '변경 적용을 다시 확인해 주세요'
                  : '검토가 끝나기를 기다리고 있어요'}
            </Text>
            <View style={styles.rowButtons}>
              <AppButton label={activeActionLabel(activeScan)} compact style={styles.flex} onPress={continueScan} />
              <AppButton label="버리기" compact tone="danger" onPress={confirmDiscard} />
            </View>
          </Card>
        )}

        <AppButton
          label={activeScan ? '진행 중인 스캔이 있어요' : '냉장고 사진 스캔'}
          disabled={Boolean(activeScan)}
          onPress={() => router.push('/scan')}
        />

        <View style={styles.section}>
          <SectionTitle>직접 추가</SectionTitle>
          <Card>
            <TextInput
              accessibilityLabel="식재료 이름"
              placeholder="예: 계란"
              placeholderTextColor={colors.disabled}
              style={styles.input}
              value={name}
              onChangeText={setName}
            />
            <View style={styles.manualRow}>
              <TextInput
                accessibilityLabel="수량"
                keyboardType="number-pad"
                style={[styles.input, styles.quantityInput]}
                value={quantity}
                onChangeText={setQuantity}
              />
              {(['count', 'package'] as UnitKind[]).map((unit) => (
                <Pressable
                  key={unit}
                  accessibilityRole="button"
                  onPress={() => setUnitKind(unit)}
                  style={[styles.unitChoice, unitKind === unit && styles.unitChoiceSelected]}
                >
                  <Text style={[styles.unitText, unitKind === unit && styles.unitTextSelected]}>
                    {unit === 'count' ? '개' : '팩'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <AppButton label="재고에 추가" compact disabled={busy} onPress={() => void addManually()} />
          </Card>
        </View>

        <View style={styles.section}>
          <SectionTitle>현재 재고 · {items.filter((item) => item.status === 'active').length}</SectionTitle>
          {items.length === 0 ? (
            <Card>
              <Text style={styles.emptyTitle}>아직 냉장고가 비어 있어요</Text>
              <Text style={styles.emptyBody}>사진을 스캔하거나 첫 식재료를 직접 추가해 보세요.</Text>
            </Card>
          ) : (
            items.map((item) => (
              <Card key={item.id} style={[styles.itemCard, item.status === 'depleted' && styles.depletedCard]}>
                <View style={styles.itemTop}>
                  <View style={styles.flex}>
                    <Text style={[styles.itemName, item.status === 'depleted' && styles.depletedText]}>
                      {item.displayName}
                    </Text>
                    <Text style={styles.itemMeta}>{item.status === 'depleted' ? '소진됨' : '냉장 보관'}</Text>
                  </View>
                  <Text style={styles.itemQuantity}>
                    {item.quantity}{item.unitKind === 'count' ? '개' : '팩'}
                  </Text>
                </View>
                <View style={styles.rowButtons}>
                  <AppButton
                    label="+1"
                    compact
                    tone="secondary"
                    style={styles.flex}
                    onPress={() => void updateQuantity(item, item.quantity + 1)}
                  />
                  <AppButton
                    label="소진"
                    compact
                    tone="danger"
                    style={styles.flex}
                    disabled={item.quantity === 0}
                    onPress={() => void updateQuantity(item, 0)}
                  />
                </View>
              </Card>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: 20, paddingBottom: 44, gap: 16 },
  hero: { paddingVertical: 12 },
  eyebrow: { color: colors.primary, fontWeight: '800', fontSize: 13, letterSpacing: 1.2 },
  heroTitle: { color: colors.ink, fontWeight: '900', fontSize: 31, lineHeight: 39, marginTop: 7 },
  heroBody: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 10 },
  section: { marginTop: 10 },
  noticeCard: { backgroundColor: '#FFF8E7', gap: 10 },
  noticeTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  noticeBody: { color: colors.muted, lineHeight: 21 },
  activeCard: { backgroundColor: colors.primarySoft, gap: 9 },
  activeLabel: { color: colors.primary, fontWeight: '800', fontSize: 12 },
  activeTitle: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  rowButtons: { flexDirection: 'row', gap: 10, marginTop: 5 },
  flex: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    color: colors.ink,
    backgroundColor: '#FAFBF9',
    fontSize: 16,
    marginBottom: 10,
  },
  manualRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  quantityInput: { width: 82 },
  unitChoice: {
    minWidth: 56,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#F0F2EF',
  },
  unitChoiceSelected: { backgroundColor: colors.primarySoft },
  unitText: { color: colors.muted, fontWeight: '700' },
  unitTextSelected: { color: colors.primary },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  emptyBody: { color: colors.muted, lineHeight: 22, marginTop: 6 },
  itemCard: { marginBottom: 10 },
  depletedCard: { opacity: 0.68 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemName: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  itemMeta: { color: colors.muted, fontSize: 13, marginTop: 4 },
  itemQuantity: { color: colors.primary, fontWeight: '900', fontSize: 23 },
  depletedText: { textDecorationLine: 'line-through' },
});

