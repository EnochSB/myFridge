import type { ScanState } from './types';

const allowedTransitions: Record<ScanState, readonly ScanState[]> = {
  captured: ['analyzing', 'analysis_failed', 'discarded'],
  analyzing: ['awaiting_review', 'analysis_failed'],
  analysis_failed: ['analyzing', 'discarded'],
  awaiting_review: ['applying', 'discarded'],
  applying: ['applied', 'apply_failed'],
  apply_failed: ['applying', 'discarded'],
  applied: [],
  discarded: [],
};

export function canTransitionScan(from: ScanState, to: ScanState) {
  return allowedTransitions[from].includes(to);
}

