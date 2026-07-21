import { analyzeResponseSchema, apiErrorSchema, type AnalyzeResponse } from '@/src/domain/contracts';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8000').replace(/\/$/, '');
const TIMEOUT_MS = 35_000;

export class AnalyzeApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'AnalyzeApiError';
  }
}

export function getApiUrl() {
  return API_URL;
}

export async function checkApiHealth() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(`${API_URL}/health`, { signal: controller.signal });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof body !== 'object' || body === null || !('status' in body)) {
      throw new Error(`서버가 정상 응답을 보내지 않았습니다. (HTTP ${response.status})`);
    }
    if ((body as { status: unknown }).status !== 'ok') {
      throw new Error('서버가 준비 상태가 아닙니다.');
    }
    return { apiUrl: API_URL, status: 'ok' as const };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('서버 연결 확인 시간이 초과되었습니다.');
    }
    throw error instanceof Error ? error : new Error('서버에 연결할 수 없습니다.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeScan(input: {
  scanId: string;
  photoUri: string;
  token: string;
  capturedAt: string;
}): Promise<AnalyzeResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const form = new FormData();
  form.append(
    'image',
    {
      uri: input.photoUri,
      name: `${input.scanId}.jpg`,
      type: 'image/jpeg',
    } as unknown as Blob,
  );
  form.append(
    'metadata',
    JSON.stringify({
      scan_id: input.scanId,
      captured_at: input.capturedAt,
      client_version: 'mobile-demo-1.0.0',
      schema_version: 1,
    }),
  );

  try {
    const response = await fetch(`${API_URL}/v1/scans/analyze`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.token}` },
      body: form,
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsedError = apiErrorSchema.safeParse(body);
      if (parsedError.success) {
        throw new AnalyzeApiError(
          parsedError.data.error.message,
          parsedError.data.error.code,
          parsedError.data.error.retryable,
        );
      }
      throw new AnalyzeApiError('분석 서버가 예상하지 못한 응답을 보냈습니다.', 'BAD_RESPONSE', true);
    }

    const parsed = analyzeResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new AnalyzeApiError('분석 결과 형식이 앱과 맞지 않습니다.', 'SCHEMA_MISMATCH', false);
    }
    if (parsed.data.scan_id !== input.scanId) {
      throw new AnalyzeApiError('다른 스캔의 분석 결과를 받았습니다.', 'SCAN_ID_MISMATCH', false);
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof AnalyzeApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AnalyzeApiError('분석 시간이 초과되었습니다. 다시 시도해 주세요.', 'TIMEOUT', true);
    }
    throw new AnalyzeApiError('분석 서버에 연결할 수 없습니다.', 'NETWORK_ERROR', true);
  } finally {
    clearTimeout(timeout);
  }
}
