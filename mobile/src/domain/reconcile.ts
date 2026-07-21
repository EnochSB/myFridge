import type { Detection } from './contracts';
import type { InventoryItem, ReviewProposal, UnitKind } from './types';

interface GroupedDetection {
  foodKey: string;
  displayName: string;
  unitKind: UnitKind;
  observedQuantity: number | null;
  confidence: number;
}

function groupDetections(detections: Detection[]): GroupedDetection[] {
  const grouped = new Map<string, GroupedDetection>();

  for (const detection of detections) {
    const key = `${detection.food_key}:${detection.unit_kind}`;
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        foodKey: detection.food_key,
        displayName: detection.display_name,
        unitKind: detection.unit_kind,
        observedQuantity: detection.observed_quantity,
        confidence: detection.confidence,
      });
      continue;
    }

    current.observedQuantity =
      current.observedQuantity === null || detection.observed_quantity === null
        ? null
        : current.observedQuantity + detection.observed_quantity;
    if (detection.confidence > current.confidence) {
      current.displayName = detection.display_name;
      current.confidence = detection.confidence;
    }
  }

  return [...grouped.values()];
}

function proposalId(scanId: string, kind: string, foodKey: string, index: number) {
  return `${scanId}:${kind}:${foodKey}:${index}`;
}

export function buildReviewProposals(
  scanId: string,
  detections: Detection[],
  inventory: InventoryItem[],
): ReviewProposal[] {
  const proposals: ReviewProposal[] = [];
  const seenInventoryIds = new Set<string>();
  const grouped = groupDetections(detections);

  for (const detection of grouped) {
    const matches = inventory.filter(
      (item) =>
        item.status !== 'archived' &&
        item.foodKey === detection.foodKey &&
        item.storageZone === 'fridge' &&
        item.unitKind === detection.unitKind,
    );

    if (matches.length === 0) {
      proposals.push({
        id: proposalId(scanId, 'item_create', detection.foodKey, proposals.length),
        kind: 'item_create',
        foodKey: detection.foodKey,
        displayName: detection.displayName,
        unitKind: detection.unitKind,
        observedQuantity: detection.observedQuantity,
        targetItemId: null,
        targetItemVersion: null,
        currentQuantity: null,
        suggestedQuantity: detection.observedQuantity,
        confidence: detection.confidence,
        reason: '현재 재고에서 같은 식재료를 찾지 못했습니다.',
        requiresManualMatch: false,
      });
      continue;
    }

    if (matches.length > 1) {
      matches.forEach((item) => seenInventoryIds.add(item.id));
      proposals.push({
        id: proposalId(scanId, 'match_confirmation', detection.foodKey, proposals.length),
        kind: 'match_confirmation',
        foodKey: detection.foodKey,
        displayName: detection.displayName,
        unitKind: detection.unitKind,
        observedQuantity: detection.observedQuantity,
        targetItemId: null,
        targetItemVersion: null,
        currentQuantity: null,
        suggestedQuantity: detection.observedQuantity,
        confidence: detection.confidence,
        reason: '같은 식재료 후보가 여러 개라 직접 확인이 필요합니다.',
        requiresManualMatch: true,
      });
      continue;
    }

    const match = matches[0];
    seenInventoryIds.add(match.id);
    if (detection.observedQuantity === null || detection.observedQuantity === match.quantity) {
      continue;
    }

    const kind =
      detection.observedQuantity > match.quantity ? 'quantity_increase' : 'quantity_decrease';
    proposals.push({
      id: proposalId(scanId, kind, detection.foodKey, proposals.length),
      kind,
      foodKey: detection.foodKey,
      displayName: detection.displayName,
      unitKind: detection.unitKind,
      observedQuantity: detection.observedQuantity,
      targetItemId: match.id,
      targetItemVersion: match.version,
      currentQuantity: match.quantity,
      suggestedQuantity: detection.observedQuantity,
      confidence: detection.confidence,
      reason:
        kind === 'quantity_increase'
          ? `${match.quantity}에서 ${detection.observedQuantity}(으)로 늘어난 것으로 보입니다.`
          : `${match.quantity}에서 ${detection.observedQuantity}(으)로 줄어든 것으로 보입니다.`,
      requiresManualMatch: false,
    });
  }

  for (const item of inventory) {
    if (item.status !== 'active' || seenInventoryIds.has(item.id)) continue;
    proposals.push({
      id: proposalId(scanId, 'possibly_missing', item.foodKey, proposals.length),
      kind: 'possibly_missing',
      foodKey: item.foodKey,
      displayName: item.displayName,
      unitKind: item.unitKind,
      observedQuantity: null,
      targetItemId: item.id,
      targetItemVersion: item.version,
      currentQuantity: item.quantity,
      suggestedQuantity: 0,
      confidence: 0,
      reason: '이번 사진에서는 보이지 않았습니다. 실제로 소진됐는지 확인해 주세요.',
      requiresManualMatch: false,
    });
  }

  return proposals;
}
