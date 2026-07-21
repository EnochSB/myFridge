import type { Detection } from '../contracts';
import { buildReviewProposals } from '../reconcile';
import type { InventoryItem } from '../types';

const scanId = '02f03b7b-2752-4fd3-b71f-f25e5876da32';

function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'item-1',
    foodKey: 'egg',
    displayName: '계란',
    quantity: 4,
    unitKind: 'count',
    storageZone: 'fridge',
    status: 'active',
    version: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function detection(overrides: Partial<Detection> = {}): Detection {
  return {
    food_key: 'egg',
    display_name: '계란',
    raw_name: '계란',
    observed_quantity: 6,
    unit_kind: 'count',
    confidence: 0.96,
    bbox: [0.1, 0.1, 0.5, 0.5],
    ...overrides,
  };
}

describe('inventory reconciliation', () => {
  it('proposes a new item when no exact inventory match exists', () => {
    const proposals = buildReviewProposals(scanId, [detection()], []);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ kind: 'item_create', suggestedQuantity: 6 });
  });

  it('proposes an optimistic-lock-aware quantity increase for one exact match', () => {
    const proposals = buildReviewProposals(scanId, [detection()], [item()]);
    expect(proposals[0]).toMatchObject({
      kind: 'quantity_increase',
      targetItemId: 'item-1',
      targetItemVersion: 2,
      currentQuantity: 4,
      suggestedQuantity: 6,
    });
  });

  it('does not infer a quantity delta when the model cannot count', () => {
    const proposals = buildReviewProposals(
      scanId,
      [detection({ observed_quantity: null })],
      [item()],
    );
    expect(proposals).toHaveLength(0);
  });

  it('requires manual matching when duplicate exact inventory rows exist', () => {
    const proposals = buildReviewProposals(scanId, [detection()], [item(), item({ id: 'item-2' })]);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ kind: 'match_confirmation', requiresManualMatch: true });
  });

  it('never auto-deletes an unseen active item', () => {
    const proposals = buildReviewProposals(scanId, [], [item()]);
    expect(proposals[0]).toMatchObject({ kind: 'possibly_missing', suggestedQuantity: 0 });
  });

  it('groups duplicate detections before proposing a quantity', () => {
    const proposals = buildReviewProposals(scanId, [detection(), detection({ observed_quantity: 2 })], []);
    expect(proposals).toHaveLength(1);
    expect(proposals[0].suggestedQuantity).toBe(8);
  });
});

