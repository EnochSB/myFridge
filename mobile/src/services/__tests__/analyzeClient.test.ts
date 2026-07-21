import { checkApiHealth } from '../analyzeClient';

describe('API health diagnostic', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('accepts only the expected healthy response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    }) as typeof fetch;

    await expect(checkApiHealth()).resolves.toMatchObject({ status: 'ok' });
    expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/health$/), {
      signal: expect.any(AbortSignal),
    });
  });

  it('rejects an unhealthy or unexpected server response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ status: 'starting' }),
    }) as typeof fetch;

    await expect(checkApiHealth()).rejects.toThrow('HTTP 503');
  });
});

