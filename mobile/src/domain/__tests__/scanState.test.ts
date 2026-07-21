import { canTransitionScan } from '../scanState';

describe('scan state machine', () => {
  it('allows retry after an interrupted analysis', () => {
    expect(canTransitionScan('analysis_failed', 'analyzing')).toBe(true);
  });

  it('does not allow a completed scan to be applied twice', () => {
    expect(canTransitionScan('applied', 'applying')).toBe(false);
  });

  it('allows only applying to reach applied', () => {
    expect(canTransitionScan('awaiting_review', 'applied')).toBe(false);
    expect(canTransitionScan('applying', 'applied')).toBe(true);
  });
});

