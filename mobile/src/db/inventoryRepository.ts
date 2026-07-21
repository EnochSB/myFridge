import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { AnalyzeResponse } from '@/src/domain/contracts';
import type {
  InventoryItem,
  ProposalDecision,
  ReviewProposal,
  ScanSession,
  UnitKind,
} from '@/src/domain/types';

interface InventoryRow {
  id: string;
  food_key: string;
  display_name: string;
  quantity: number;
  unit_kind: UnitKind;
  storage_zone: 'fridge';
  status: 'active' | 'depleted' | 'archived';
  version: number;
  created_at: string;
  updated_at: string;
}

interface ScanRow {
  id: string;
  image_sha256: string | null;
  photo_uri: string;
  state: ScanSession['state'];
  schema_version: number;
  model_version: string | null;
  detections_json: string;
  proposals_json: string;
  error_code: string | null;
  created_at: string;
  updated_at: string;
}

function mapInventory(row: InventoryRow): InventoryItem {
  return {
    id: row.id,
    foodKey: row.food_key,
    displayName: row.display_name,
    quantity: row.quantity,
    unitKind: row.unit_kind,
    storageZone: row.storage_zone,
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapScan(row: ScanRow): ScanSession {
  return {
    id: row.id,
    imageSha256: row.image_sha256,
    photoUri: row.photo_uri,
    state: row.state,
    schemaVersion: row.schema_version,
    modelVersion: row.model_version,
    detectionsJson: row.detections_json,
    proposalsJson: row.proposals_json,
    errorCode: row.error_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listInventory(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<InventoryRow>(
    `SELECT * FROM inventory_items
     WHERE status != 'archived'
     ORDER BY status = 'depleted', display_name COLLATE NOCASE`,
  );
  return rows.map(mapInventory);
}

export async function getScanSession(db: SQLiteDatabase, scanId: string) {
  const row = await db.getFirstAsync<ScanRow>('SELECT * FROM scan_sessions WHERE id = ?', scanId);
  return row ? mapScan(row) : null;
}

export async function getActiveScanSession(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<ScanRow>(
    `SELECT * FROM scan_sessions
     WHERE state NOT IN ('applied', 'discarded')
     ORDER BY created_at DESC LIMIT 1`,
  );
  return row ? mapScan(row) : null;
}

export async function createScanSession(db: SQLiteDatabase, scanId: string, photoUri: string) {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO scan_sessions
      (id, photo_uri, state, schema_version, created_at, updated_at)
     VALUES (?, ?, 'captured', 1, ?, ?)`,
    scanId,
    photoUri,
    now,
    now,
  );
}

export async function markScanAnalyzing(db: SQLiteDatabase, scanId: string) {
  const result = await db.runAsync(
    `UPDATE scan_sessions SET state = 'analyzing', error_code = NULL, updated_at = ?
     WHERE id = ? AND state IN ('captured', 'analysis_failed')`,
    new Date().toISOString(),
    scanId,
  );
  if (result.changes !== 1) throw new Error('분석할 수 없는 스캔 상태입니다.');
}

export async function saveScanAnalysis(
  db: SQLiteDatabase,
  response: AnalyzeResponse,
  proposals: ReviewProposal[],
) {
  const result = await db.runAsync(
    `UPDATE scan_sessions
     SET state = 'awaiting_review', image_sha256 = ?, model_version = ?,
         detections_json = ?, proposals_json = ?, error_code = NULL, updated_at = ?
     WHERE id = ? AND state = 'analyzing'`,
    response.image_sha256,
    response.model_version,
    JSON.stringify(response.detections),
    JSON.stringify(proposals),
    new Date().toISOString(),
    response.scan_id,
  );
  if (result.changes !== 1) throw new Error('분석 결과를 저장할 수 없는 스캔 상태입니다.');
}

export async function markScanAnalysisFailed(
  db: SQLiteDatabase,
  scanId: string,
  errorCode: string,
) {
  await db.runAsync(
    `UPDATE scan_sessions
     SET state = 'analysis_failed', error_code = ?, updated_at = ?
     WHERE id = ? AND state IN ('captured', 'analyzing', 'analysis_failed')`,
    errorCode,
    new Date().toISOString(),
    scanId,
  );
}

export async function recoverInterruptedScans(db: SQLiteDatabase) {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE scan_sessions
     SET state = 'analysis_failed', error_code = 'INTERRUPTED', updated_at = ?
     WHERE state = 'analyzing'`,
    now,
  );
  await db.runAsync(
    `UPDATE scan_sessions
     SET state = 'apply_failed', error_code = 'INTERRUPTED', updated_at = ?
     WHERE state = 'applying'`,
    now,
  );
}

export async function discardScan(db: SQLiteDatabase, scanId: string) {
  const result = await db.runAsync(
    `UPDATE scan_sessions SET state = 'discarded', updated_at = ?
     WHERE id = ? AND state NOT IN ('applied', 'discarded')`,
    new Date().toISOString(),
    scanId,
  );
  if (result.changes !== 1) throw new Error('이미 완료되었거나 폐기된 스캔입니다.');
}

export async function listRetainedPhotoUris(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ photo_uri: string }>(
    `SELECT photo_uri FROM scan_sessions
     WHERE state NOT IN ('applied', 'discarded')`,
  );
  return rows.map((row) => row.photo_uri);
}

export async function manualAddInventoryItem(
  db: SQLiteDatabase,
  input: { foodKey: string; displayName: string; quantity: number; unitKind: UnitKind },
) {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    throw new Error('수량은 0 이상의 정수여야 합니다.');
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    const now = new Date().toISOString();
    const matches = await txn.getAllAsync<InventoryRow>(
      `SELECT * FROM inventory_items
       WHERE food_key = ? AND unit_kind = ? AND storage_zone = 'fridge' AND status != 'archived'`,
      input.foodKey,
      input.unitKind,
    );
    if (matches.length > 1) throw new Error('같은 식재료가 여러 개라 먼저 재고를 정리해 주세요.');

    if (matches.length === 1) {
      const before = mapInventory(matches[0]);
      const nextQuantity = before.quantity + input.quantity;
      const nextStatus = nextQuantity === 0 ? 'depleted' : 'active';
      await txn.runAsync(
        `UPDATE inventory_items
         SET quantity = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ?`,
        nextQuantity,
        nextStatus,
        now,
        before.id,
      );
      await txn.runAsync(
        `INSERT INTO applied_changes
          (id, source, kind, before_json, after_json, applied_at)
         VALUES (?, 'user', 'manual_increment', ?, ?, ?)`,
        randomUUID(),
        JSON.stringify(before),
        JSON.stringify({ ...before, quantity: nextQuantity, status: nextStatus }),
        now,
      );
      return;
    }

    const item: InventoryItem = {
      id: randomUUID(),
      foodKey: input.foodKey,
      displayName: input.displayName.trim(),
      quantity: input.quantity,
      unitKind: input.unitKind,
      storageZone: 'fridge',
      status: input.quantity === 0 ? 'depleted' : 'active',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await txn.runAsync(
      `INSERT INTO inventory_items
        (id, food_key, display_name, quantity, unit_kind, storage_zone, status,
         version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'fridge', ?, 1, ?, ?)`,
      item.id,
      item.foodKey,
      item.displayName,
      item.quantity,
      item.unitKind,
      item.status,
      now,
      now,
    );
    await txn.runAsync(
      `INSERT INTO applied_changes
        (id, source, kind, before_json, after_json, applied_at)
       VALUES (?, 'user', 'manual_create', NULL, ?, ?)`,
      randomUUID(),
      JSON.stringify(item),
      now,
    );
  });
}

export async function setInventoryQuantity(
  db: SQLiteDatabase,
  itemId: string,
  quantity: number,
) {
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error('수량은 0 이상의 정수여야 합니다.');
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<InventoryRow>('SELECT * FROM inventory_items WHERE id = ?', itemId);
    if (!row) throw new Error('재고 항목을 찾을 수 없습니다.');
    const before = mapInventory(row);
    const now = new Date().toISOString();
    const status = quantity === 0 ? 'depleted' : 'active';
    await txn.runAsync(
      `UPDATE inventory_items
       SET quantity = ?, status = ?, version = version + 1, updated_at = ? WHERE id = ?`,
      quantity,
      status,
      now,
      itemId,
    );
    await txn.runAsync(
      `INSERT INTO applied_changes
        (id, source, kind, before_json, after_json, applied_at)
       VALUES (?, 'user', 'manual_set_quantity', ?, ?, ?)`,
      randomUUID(),
      JSON.stringify(before),
      JSON.stringify({ ...before, quantity, status }),
      now,
    );
  });
}

function requireQuantity(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isInteger(value) || value < 0) {
    throw new Error('선택한 변경의 수량을 확인해 주세요.');
  }
  return value;
}

export async function applyReview(
  db: SQLiteDatabase,
  scanId: string,
  decisions: ProposalDecision[],
) {
  try {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const scan = await txn.getFirstAsync<ScanRow>(
        `SELECT * FROM scan_sessions WHERE id = ? AND state IN ('awaiting_review', 'apply_failed')`,
        scanId,
      );
      if (!scan) throw new Error('검토를 적용할 수 없는 스캔 상태입니다.');

      const proposals = JSON.parse(scan.proposals_json) as ReviewProposal[];
      const proposalById = new Map(proposals.map((proposal) => [proposal.id, proposal]));
      const now = new Date().toISOString();
      await txn.runAsync(
        `UPDATE scan_sessions SET state = 'applying', error_code = NULL, updated_at = ? WHERE id = ?`,
        now,
        scanId,
      );

      for (const decision of decisions.filter((item) => item.selected)) {
        const proposal = proposalById.get(decision.proposalId);
        if (!proposal) throw new Error('알 수 없는 변경 제안입니다.');

        if (proposal.kind === 'item_create') {
          const quantity = requireQuantity(decision.quantity ?? proposal.suggestedQuantity);
          const item: InventoryItem = {
            id: randomUUID(),
            foodKey: proposal.foodKey,
            displayName: proposal.displayName,
            quantity,
            unitKind: proposal.unitKind,
            storageZone: 'fridge',
            status: quantity === 0 ? 'depleted' : 'active',
            version: 1,
            createdAt: now,
            updatedAt: now,
          };
          await txn.runAsync(
            `INSERT INTO inventory_items
              (id, food_key, display_name, quantity, unit_kind, storage_zone, status,
               version, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'fridge', ?, 1, ?, ?)`,
            item.id,
            item.foodKey,
            item.displayName,
            item.quantity,
            item.unitKind,
            item.status,
            now,
            now,
          );
          await txn.runAsync(
            `INSERT INTO applied_changes
              (id, scan_id, proposal_id, source, kind, before_json, after_json, applied_at)
             VALUES (?, ?, ?, 'scan', ?, NULL, ?, ?)`,
            randomUUID(),
            scanId,
            proposal.id,
            proposal.kind,
            JSON.stringify(item),
            now,
          );
          continue;
        }

        const targetItemId = decision.targetItemId ?? proposal.targetItemId;
        if (!targetItemId) throw new Error('변경할 재고 항목을 선택해 주세요.');
        const row = await txn.getFirstAsync<InventoryRow>(
          `SELECT * FROM inventory_items WHERE id = ? AND status != 'archived'`,
          targetItemId,
        );
        if (!row) throw new Error('변경할 재고 항목을 찾을 수 없습니다.');
        const before = mapInventory(row);
        if (proposal.targetItemVersion !== null && before.version !== proposal.targetItemVersion) {
          throw new Error(`${before.displayName} 재고가 검토 중 변경되었습니다. 다시 스캔해 주세요.`);
        }
        if (
          proposal.kind === 'match_confirmation' &&
          (before.foodKey !== proposal.foodKey || before.unitKind !== proposal.unitKind)
        ) {
          throw new Error('선택한 재고 항목이 인식 결과와 맞지 않습니다.');
        }
        const quantity = requireQuantity(decision.quantity ?? proposal.suggestedQuantity);
        const status = quantity === 0 ? 'depleted' : 'active';
        const update = await txn.runAsync(
          `UPDATE inventory_items
           SET quantity = ?, status = ?, version = version + 1, updated_at = ?
           WHERE id = ? AND version = ?`,
          quantity,
          status,
          now,
          before.id,
          before.version,
        );
        if (update.changes !== 1) throw new Error('재고가 동시에 변경되었습니다. 다시 시도해 주세요.');
        await txn.runAsync(
          `INSERT INTO applied_changes
            (id, scan_id, proposal_id, source, kind, before_json, after_json, applied_at)
           VALUES (?, ?, ?, 'scan', ?, ?, ?, ?)`,
          randomUUID(),
          scanId,
          proposal.id,
          proposal.kind,
          JSON.stringify(before),
          JSON.stringify({ ...before, quantity, status, version: before.version + 1 }),
          now,
        );
      }

      await txn.runAsync(
        `UPDATE scan_sessions
         SET state = 'applied', error_code = NULL, updated_at = ?
         WHERE id = ? AND state = 'applying'`,
        now,
        scanId,
      );
    });
  } catch (error) {
    await db.runAsync(
      `UPDATE scan_sessions SET state = 'apply_failed', error_code = 'APPLY_FAILED', updated_at = ?
       WHERE id = ? AND state IN ('awaiting_review', 'apply_failed')`,
      new Date().toISOString(),
      scanId,
    );
    throw error;
  }
}

