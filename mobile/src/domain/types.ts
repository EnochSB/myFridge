export type UnitKind = 'count' | 'package';
export type StorageZone = 'fridge';
export type InventoryStatus = 'active' | 'depleted' | 'archived';

export interface InventoryItem {
  id: string;
  foodKey: string;
  displayName: string;
  quantity: number;
  unitKind: UnitKind;
  storageZone: StorageZone;
  status: InventoryStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type ScanState =
  | 'captured'
  | 'analyzing'
  | 'analysis_failed'
  | 'awaiting_review'
  | 'applying'
  | 'apply_failed'
  | 'applied'
  | 'discarded';

export type ProposalKind =
  | 'item_create'
  | 'quantity_increase'
  | 'quantity_decrease'
  | 'possibly_missing'
  | 'match_confirmation';

export interface ReviewProposal {
  id: string;
  kind: ProposalKind;
  foodKey: string;
  displayName: string;
  unitKind: UnitKind;
  observedQuantity: number | null;
  targetItemId: string | null;
  targetItemVersion: number | null;
  currentQuantity: number | null;
  suggestedQuantity: number | null;
  confidence: number;
  reason: string;
  requiresManualMatch: boolean;
}

export interface ScanSession {
  id: string;
  imageSha256: string | null;
  photoUri: string;
  state: ScanState;
  schemaVersion: number;
  modelVersion: string | null;
  detectionsJson: string;
  proposalsJson: string;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalDecision {
  proposalId: string;
  selected: boolean;
  quantity?: number;
  targetItemId?: string;
}
