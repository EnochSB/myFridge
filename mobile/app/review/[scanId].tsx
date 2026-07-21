import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SafeAreaView } from 'react-native-safe-area-context';

import { applyReview, discardScan, getScanSession } from '@/src/db/inventoryRepository';
import type { ProposalDecision, ReviewProposal, ScanSession } from '@/src/domain/types';
import { deleteOwnedPhoto } from '@/src/services/photoStore';
import { AppButton, Card } from '@/src/ui/components';
import { colors } from '@/src/ui/theme';

interface ReviewEdit {
  selected: boolean;
  quantity: string;
}

const kindLabels: Record<ReviewProposal['kind'], string> = {
  item_create: '새 재고',
  quantity_increase: '수량 증가',
  quantity_decrease: '수량 감소',
  possibly_missing: '사진에서 안 보임',
  match_confirmation: '재고 연결 필요',
};

export default function ReviewScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { scanId } = useLocalSearchParams<{ scanId: string }>();
  const [session, setSession] = useState<ScanSession | null>(null);
  const [proposals, setProposals] = useState<ReviewProposal[]>([]);
  const [edits, setEdits] = useState<Record<string, ReviewEdit>>({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const nextSession = await getScanSession(db, scanId);
      if (!nextSession) throw new Error('검토할 스캔을 찾을 수 없습니다.');
      if (!['awaiting_review', 'apply_failed'].includes(nextSession.state)) {
        throw new Error('이미 처리되었거나 아직 검토할 수 없는 스캔입니다.');
      }
      const nextProposals = JSON.parse(nextSession.proposalsJson) as ReviewProposal[];
      setSession(nextSession);
      setProposals(nextProposals);
      setEdits(
        Object.fromEntries(
          nextProposals.map((proposal) => [
            proposal.id,
            {
              selected: false,
              quantity: proposal.suggestedQuantity === null ? '' : String(proposal.suggestedQuantity),
            },
          ]),
        ),
      );
    })().catch((error) =>
      setLoadError(error instanceof Error ? error.message : '검토 정보를 불러오지 못했습니다.'),
    );
  }, [db, scanId]);

  const toggle = (proposal: ReviewProposal) => {
    if (proposal.requiresManualMatch) return;
    setEdits((current) => ({
      ...current,
      [proposal.id]: { ...current[proposal.id], selected: !current[proposal.id]?.selected },
    }));
  };

  const changeQuantity = (proposalId: string, quantity: string) => {
    setEdits((current) => ({
      ...current,
      [proposalId]: { ...current[proposalId], quantity },
    }));
  };

  const apply = async () => {
    if (!session) return;
    const decisions: ProposalDecision[] = [];
    for (const proposal of proposals) {
      const edit = edits[proposal.id] ?? { selected: false, quantity: '' };
      if (edit.selected && !/^\d+$/.test(edit.quantity.trim())) {
        Alert.alert('수량 확인', `${proposal.displayName}의 수량을 0 이상의 정수로 입력해 주세요.`);
        return;
      }
      decisions.push({
        proposalId: proposal.id,
        selected: edit.selected,
        quantity: edit.selected ? Number(edit.quantity) : undefined,
      });
    }

    setBusy(true);
    try {
      await applyReview(db, session.id, decisions);
      deleteOwnedPhoto(session.photoUri);
      router.replace('/');
    } catch (error) {
      Alert.alert('변경을 적용하지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDiscard = () => {
    if (!session) return;
    Alert.alert('분석 결과를 버릴까요?', '아직 재고에는 아무것도 반영되지 않았습니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '버리기',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await discardScan(db, session.id);
            deleteOwnedPhoto(session.photoUri);
            router.replace('/');
          })().catch((error) =>
            Alert.alert('버리지 못했어요', error instanceof Error ? error.message : '다시 시도해 주세요.'),
          );
        },
      },
    ]);
  };

  if (loadError) {
    return (
      <SafeAreaView edges={['bottom']} style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.errorTitle}>검토 화면을 열 수 없어요</Text>
          <Text style={styles.errorBody}>{loadError}</Text>
          <AppButton label="냉장고로 돌아가기" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={styles.title}>바뀐 것만 골라 주세요.</Text>
          <Text style={styles.body}>처음에는 모두 선택 해제되어 있습니다. 선택하지 않은 제안은 저장되지 않습니다.</Text>
        </View>

        {session && <Image source={{ uri: session.photoUri }} resizeMode="cover" style={styles.photo} />}

        {proposals.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>변경할 재고를 찾지 못했어요</Text>
            <Text style={styles.body}>분석을 완료 처리하거나 결과를 버릴 수 있습니다.</Text>
          </Card>
        ) : (
          proposals.map((proposal) => {
            const edit = edits[proposal.id] ?? { selected: false, quantity: '' };
            return (
              <Card
                key={proposal.id}
                style={[
                  styles.proposalCard,
                  edit.selected && styles.proposalSelected,
                  proposal.requiresManualMatch && styles.proposalDisabled,
                ]}
              >
                  <View style={styles.proposalTop}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: edit.selected,
                        disabled: proposal.requiresManualMatch,
                      }}
                      hitSlop={10}
                      onPress={() => toggle(proposal)}
                      style={[styles.checkbox, edit.selected && styles.checkboxSelected]}
                    >
                      {edit.selected && <Text style={styles.checkmark}>✓</Text>}
                    </Pressable>
                    <View style={styles.flex}>
                      <Text style={styles.kind}>{kindLabels[proposal.kind]}</Text>
                      <Text style={styles.foodName}>{proposal.displayName}</Text>
                    </View>
                    {proposal.confidence > 0 && (
                      <Text style={styles.confidence}>{Math.round(proposal.confidence * 100)}%</Text>
                    )}
                  </View>
                  <Text style={styles.reason}>{proposal.reason}</Text>
                  {proposal.requiresManualMatch ? (
                    <Text style={styles.manualNotice}>이 데모에서는 직접 추가 흐름으로 정리해 주세요.</Text>
                  ) : (
                    <View style={styles.quantityRow}>
                      <Text style={styles.quantityLabel}>반영할 수량</Text>
                      <TextInput
                        accessibilityLabel={`${proposal.displayName} 반영 수량`}
                        editable={edit.selected}
                        keyboardType="number-pad"
                        value={edit.quantity}
                        onChangeText={(value) => changeQuantity(proposal.id, value)}
                        style={[styles.quantityInput, !edit.selected && styles.quantityInputDisabled]}
                      />
                      <Text style={styles.unit}>{proposal.unitKind === 'count' ? '개' : '팩'}</Text>
                    </View>
                  )}
              </Card>
            );
          })
        )}

        <View style={styles.actions}>
          <AppButton label={busy ? '적용 중…' : '선택한 변경 적용'} disabled={busy || !session} onPress={() => void apply()} />
          <AppButton label="분석 결과 버리기" tone="danger" disabled={busy || !session} onPress={confirmDiscard} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: 20, paddingBottom: 44, gap: 14 },
  centered: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  title: { color: colors.ink, fontSize: 28, lineHeight: 36, fontWeight: '900' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 8 },
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: 20, backgroundColor: colors.border },
  proposalCard: { gap: 11, shadowOpacity: 0.03 },
  proposalSelected: { borderWidth: 2, borderColor: colors.primary, backgroundColor: '#FBFFFB' },
  proposalDisabled: { opacity: 0.62 },
  proposalTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: '#FFFFFF', fontWeight: '900' },
  flex: { flex: 1 },
  kind: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  foodName: { color: colors.ink, fontSize: 19, fontWeight: '900', marginTop: 2 },
  confidence: { color: colors.muted, fontWeight: '700' },
  reason: { color: colors.muted, lineHeight: 21 },
  manualNotice: { color: colors.danger, fontWeight: '700', lineHeight: 20 },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quantityLabel: { color: colors.ink, fontWeight: '700', flex: 1 },
  quantityInput: {
    width: 70,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    textAlign: 'center',
    color: colors.ink,
    backgroundColor: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  quantityInputDisabled: { borderColor: colors.border, backgroundColor: '#F0F2EF', color: colors.disabled },
  unit: { color: colors.muted, width: 22 },
  actions: { gap: 10, marginTop: 6 },
  emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  errorTitle: { color: colors.danger, fontSize: 21, fontWeight: '900', textAlign: 'center' },
  errorBody: { color: colors.muted, lineHeight: 22, textAlign: 'center' },
});
