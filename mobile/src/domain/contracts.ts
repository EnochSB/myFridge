import { z } from 'zod';

const unitKindSchema = z.enum(['count', 'package']);

export const detectionSchema = z.object({
  food_key: z.string().regex(/^[a-z0-9][a-z0-9:_-]{0,63}$/),
  display_name: z.string().min(1).max(80),
  raw_name: z.string().min(1).max(120),
  observed_quantity: z.number().int().min(0).max(999).nullable(),
  unit_kind: unitKindSchema,
  confidence: z.number().min(0).max(1),
  bbox: z
    .tuple([
      z.number().min(0).max(1),
      z.number().min(0).max(1),
      z.number().min(0).max(1),
      z.number().min(0).max(1),
    ])
    .nullable()
    .optional(),
});

export const analyzeResponseSchema = z.object({
  schema_version: z.literal(1),
  scan_id: z.string().uuid(),
  image_sha256: z.string().regex(/^[0-9a-f]{64}$/),
  model_version: z.string().min(1).max(120),
  detections: z.array(detectionSchema),
  warnings: z.array(z.string()).default([]),
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean(),
    request_id: z.string(),
  }),
});

export type Detection = z.infer<typeof detectionSchema>;
export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

