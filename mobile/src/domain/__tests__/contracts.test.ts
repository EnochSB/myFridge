import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { analyzeResponseSchema } from '../contracts';

const fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../api/tests/fixtures/analyze_success.json'), 'utf8'),
) as Record<string, any>;

describe('analyze response contract', () => {
  it('parses the server fixture', () => {
    const parsed = analyzeResponseSchema.parse(fixture);
    expect(parsed.schema_version).toBe(1);
    expect(parsed.detections.length).toBeGreaterThan(0);
  });

  it('accepts additive fields but strips them from the parsed result', () => {
    const parsed = analyzeResponseSchema.parse({ ...fixture, future_hint: 'safe to ignore' });
    expect(parsed).not.toHaveProperty('future_hint');
  });

  it('rejects an incompatible schema version', () => {
    expect(() => analyzeResponseSchema.parse({ ...fixture, schema_version: 2 })).toThrow();
  });

  it('rejects an invalid normalized bounding box coordinate', () => {
    const invalid = {
      ...fixture,
      detections: [{ ...fixture.detections[0], bbox: [-0.1, 0.1, 0.5, 0.5] }],
    };
    expect(() => analyzeResponseSchema.parse(invalid)).toThrow();
  });
});
