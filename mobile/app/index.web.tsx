import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, SectionTitle } from '@/src/ui/components';
import { colors } from '@/src/ui/theme';

type DemoStage = 'inventory' | 'analyzing' | 'review' | 'complete';

interface DemoItem {
  id: string;
  name: string;
  quantity: number;
  unit: '개' | '팩';
}

interface DemoProposal {
  id: string;
  label: string;
  reason: string;
  quantity: number;
  unit: '개' | '팩';
  selected: boolean;
  tone: 'positive' | 'neutral';
}

const initialItems: DemoItem[] = [
  { id: 'egg', name: '계란', quantity: 4, unit: '개' },
  { id: 'milk', name: '우유', quantity: 1, unit: '팩' },
  { id: 'onion', name: '양파', quantity: 2, unit: '개' },
];

const initialProposals: DemoProposal[] = [
  {
    id: 'egg',
    label: '계란 수량 증가',
    reason: '냉장고 사진에서 계란 6개를 확인했어요.',
    quantity: 6,
    unit: '개',
    selected: true,
    tone: 'positive',
  },
  {
    id: 'yogurt',
    label: '새 재료 추가',
    reason: '기존 재고에 없는 플레인 요거트가 보여요.',
    quantity: 1,
    unit: '팩',
    selected: true,
    tone: 'positive',
  },
  {
    id: 'onion',
    label: '사진에서 보이지 않음',
    reason: '양파가 이번 사진에는 없지만 자동 삭제하지 않아요.',
    quantity: 0,
    unit: '개',
    selected: false,
    tone: 'neutral',
  },
];

export default function PresentationDemoScreen() {
  const [stage, setStage] = useState<DemoStage>(() => {
    if (typeof window === 'undefined') return 'inventory';
    const requested = new URLSearchParams(window.location.search).get('stage');
    return requested === 'review' || requested === 'complete' ? requested : 'inventory';
  });
  const [items, setItems] = useState(initialItems);
  const [proposals, setProposals] = useState(initialProposals);

  useEffect(() => {
    if (stage !== 'analyzing') return;
    const timer = setTimeout(() => setStage('review'), 1200);
    return () => clearTimeout(timer);
  }, [stage]);

  const selectedCount = useMemo(
    () => proposals.filter((proposal) => proposal.selected).length,
    [proposals],
  );

  const toggleProposal = (id: string) => {
    setProposals((current) =>
      current.map((proposal) =>
        proposal.id === id ? { ...proposal, selected: !proposal.selected } : proposal,
      ),
    );
  };

  const changeQuantity = (id: string, value: string) => {
    const quantity = Number(value.replace(/\D/g, ''));
    setProposals((current) =>
      current.map((proposal) =>
        proposal.id === id ? { ...proposal, quantity: Number.isFinite(quantity) ? quantity : 0 } : proposal,
      ),
    );
  };

  const applySelected = () => {
    const egg = proposals.find((proposal) => proposal.id === 'egg' && proposal.selected);
    const yogurt = proposals.find((proposal) => proposal.id === 'yogurt' && proposal.selected);
    setItems((current) => {
      const next = current.map((item) =>
        item.id === 'egg' && egg ? { ...item, quantity: egg.quantity } : item,
      );
      return yogurt && !next.some((item) => item.id === 'yogurt')
        ? [...next, { id: 'yogurt', name: '플레인 요거트', quantity: yogurt.quantity, unit: '팩' }]
        : next;
    });
    setStage('complete');
  };

  const resetDemo = () => {
    setItems(initialItems);
    setProposals(initialProposals);
    setStage('inventory');
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.shell}>
        <Text style={styles.appName}>나만의 냉장고</Text>
        <View style={styles.demoBanner}>
          <Text style={styles.demoBannerTitle}>발표용 안전 데모</Text>
          <Text style={styles.demoBannerBody}>고정 분석 결과로 전체 사용자 흐름을 끊김 없이 보여줍니다.</Text>
        </View>

        {stage === 'inventory' && (
          <>
            <View style={styles.hero}>
              <Text style={styles.eyebrow}>오늘의 냉장고</Text>
              <Text style={styles.heroTitle}>있는 재료를 보고,{`\n`}필요한 것만 채워요</Text>
              <Text style={styles.heroBody}>
                AI는 바뀐 재고를 제안하고, 반영 여부는 사용자가 직접 결정합니다.
              </Text>
            </View>
            <DemoButton label="냉장고 사진 분석 시작" onPress={() => setStage('analyzing')} />
            <Inventory items={items} />
          </>
        )}

        {stage === 'analyzing' && (
          <View style={styles.centered}>
            <View style={styles.scanFrame}>
              <Text style={styles.scanEmoji}>🥚 🥛 🥬</Text>
              <View style={styles.scanLine} />
            </View>
            <Text style={styles.analyzingTitle}>냉장고 사진을 분석하고 있어요</Text>
            <Text style={styles.heroBody}>재료 이름과 수량을 찾은 뒤 현재 재고와 비교합니다.</Text>
          </View>
        )}

        {stage === 'review' && (
          <>
            <View style={styles.hero}>
              <Text style={styles.eyebrow}>AI 분석 완료</Text>
              <Text style={styles.heroTitle}>바꿀 것만 골라주세요</Text>
              <Text style={styles.heroBody}>모든 제안은 적용 전 검토할 수 있고, 애매한 변경은 선택하지 않습니다.</Text>
            </View>
            {proposals.map((proposal) => (
              <Card
                key={proposal.id}
                style={[styles.proposalCard, proposal.selected && styles.proposalSelected]}
              >
                <View style={styles.proposalTop}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: proposal.selected }}
                    onPress={() => toggleProposal(proposal.id)}
                    style={[styles.checkbox, proposal.selected && styles.checkboxSelected]}
                  >
                    {proposal.selected && <Text style={styles.checkmark}>✓</Text>}
                  </Pressable>
                  <View style={styles.flex}>
                    <Text style={proposal.tone === 'neutral' ? styles.neutralLabel : styles.positiveLabel}>
                      {proposal.label}
                    </Text>
                    <Text style={styles.reason}>{proposal.reason}</Text>
                  </View>
                </View>
                {proposal.id !== 'onion' && (
                  <View style={styles.quantityRow}>
                    <Text style={styles.quantityLabel}>반영할 수량</Text>
                    <TextInput
                      accessibilityLabel={`${proposal.label} 반영 수량`}
                      editable={proposal.selected}
                      keyboardType="number-pad"
                      value={String(proposal.quantity)}
                      onChangeText={(value) => changeQuantity(proposal.id, value)}
                      style={[styles.quantityInput, !proposal.selected && styles.quantityInputDisabled]}
                    />
                    <Text style={styles.unit}>{proposal.unit}</Text>
                  </View>
                )}
              </Card>
            ))}
            <DemoButton label={`선택한 변경 ${selectedCount}개 적용`} onPress={applySelected} />
            <DemoButton label="처음으로" secondary onPress={resetDemo} />
          </>
        )}

        {stage === 'complete' && (
          <>
            <Card style={styles.successCard}>
              <Text style={styles.successEyebrow}>반영 완료</Text>
              <Text style={styles.successTitle}>사용자가 고른 변경만 저장했어요</Text>
              <Text style={styles.reason}>사진에서 보이지 않은 양파는 그대로 유지했습니다.</Text>
            </Card>
            <Inventory items={items} />
            <DemoButton label="데모 다시 시작" onPress={resetDemo} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

function DemoButton({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.demoButton, secondary && styles.demoButtonSecondary]}
    >
      <Text style={[styles.demoButtonText, secondary && styles.demoButtonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

function Inventory({ items }: { items: DemoItem[] }) {
  return (
    <View style={styles.section}>
      <SectionTitle>현재 재고 · {items.length}</SectionTitle>
      {items.map((item) => (
        <Card key={item.id} style={styles.itemCard}>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.itemQuantity}>{item.quantity}{item.unit}</Text>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { minHeight: '100%', padding: 24, alignItems: 'center', backgroundColor: colors.background },
  shell: { width: '100%', maxWidth: 360, gap: 14 },
  appName: { color: colors.ink, fontWeight: '900', fontSize: 17, marginBottom: 3 },
  demoBanner: { padding: 14, borderRadius: 16, backgroundColor: '#FFF2C9', borderWidth: 1, borderColor: '#E7CF83' },
  demoBannerTitle: { color: colors.ink, fontWeight: '900', fontSize: 15 },
  demoBannerBody: { color: colors.muted, marginTop: 4, lineHeight: 19 },
  demoButton: { width: '100%', minHeight: 54, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  demoButtonSecondary: { backgroundColor: colors.primarySoft },
  demoButtonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontWeight: '900', textAlign: 'center' },
  demoButtonTextSecondary: { color: colors.primary },
  hero: { paddingVertical: 12 },
  eyebrow: { color: colors.primary, fontWeight: '800', fontSize: 13, letterSpacing: 1.2 },
  heroTitle: { color: colors.ink, fontWeight: '900', fontSize: 31, lineHeight: 39, marginTop: 7 },
  heroBody: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 10 },
  section: { marginTop: 10 },
  itemCard: { marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemName: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  itemQuantity: { color: colors.primary, fontWeight: '900', fontSize: 22 },
  centered: { minHeight: 560, alignItems: 'center', justifyContent: 'center', padding: 24 },
  scanFrame: { width: '100%', minHeight: 230, borderRadius: 28, backgroundColor: '#DDEBDD', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  scanEmoji: { fontSize: 46 },
  scanLine: { position: 'absolute', left: 22, right: 22, height: 3, backgroundColor: colors.accent, top: '52%' },
  analyzingTitle: { color: colors.ink, fontWeight: '900', fontSize: 23, marginTop: 24, textAlign: 'center' },
  proposalCard: { gap: 14 },
  proposalSelected: { borderWidth: 2, borderColor: colors.primary, backgroundColor: '#FBFFFB' },
  proposalTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  checkbox: { width: 27, height: 27, borderRadius: 8, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkmark: { color: '#FFFFFF', fontWeight: '900' },
  flex: { flex: 1 },
  positiveLabel: { color: colors.primary, fontWeight: '900', fontSize: 17 },
  neutralLabel: { color: colors.danger, fontWeight: '900', fontSize: 17 },
  reason: { color: colors.muted, lineHeight: 21, marginTop: 5 },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quantityLabel: { color: colors.ink, fontWeight: '700', flex: 1 },
  quantityInput: { width: 70, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.primary, textAlign: 'center', color: colors.ink, backgroundColor: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  quantityInputDisabled: { borderColor: colors.border, backgroundColor: '#F0F2EF', color: colors.disabled },
  unit: { color: colors.muted, width: 22 },
  successCard: { backgroundColor: colors.primarySoft, gap: 5 },
  successEyebrow: { color: colors.primary, fontWeight: '900', fontSize: 13 },
  successTitle: { color: colors.ink, fontWeight: '900', fontSize: 22, lineHeight: 29 },
});
