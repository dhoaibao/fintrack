/** For the tests of S07 and its entry points: the API as the screen sees it. */
import type { AiLastCall, AiProvider, QuickAddFigures } from '@fintrack/shared';

export const id = (n: number) =>
  `abcdef00-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const WS_ID = id(100);
const TIMEZONE = 'Asia/Ho_Chi_Minh';

const wallets = [{ id: id(2), type: 'ewallet', name: 'MoMo' }].map(
  (wallet) => ({
    ...wallet,
    openingBalance: '0',
    creditLimit: null,
    balance: '0',
  }),
);

const categories = [
  { id: id(11), name: 'Cà phê', kind: 'expense', icon: 'coffee' },
].map((category) => ({ ...category, parentId: null, colorToken: 'amber' }));

export function profile(
  n: number,
  changes: Partial<AiProvider> = {},
): AiProvider {
  return {
    id: id(500 + n),
    protocol: 'openai',
    name: `Hồ sơ ${n}`,
    baseUrl: 'https://api.openai.com/v1',
    model: `model-${n}`,
    keyLast4: `000${n}`,
    temperature: 0.2,
    timeoutMs: 15_000,
    priority: n,
    enabled: true,
    lastCall: null,
    ...changes,
  };
}

export const lastCall = (
  outcome: AiLastCall['outcome'],
  httpStatus: number | null = null,
  latencyMs = 640,
): AiLastCall => ({ outcome, httpStatus, latencyMs });

export const sampleResult = {
  kind: 'expense',
  amount: '35000',
  merchant: 'cf',
  categoryId: id(11),
  walletId: id(2),
  occurredAt: '2026-11-29',
  split: null,
  confidence: 0.9,
  question: null,
};

export const someFigures = (
  changes: Partial<QuickAddFigures> = {},
): QuickAddFigures => ({
  month: '2026-11',
  parses: 312,
  saved: 100,
  correctFirstTry: 96,
  averageLatencyMs: 1100,
  firstProviderFailed: 7,
  ...changes,
});

export type Answer = (
  signal?: AbortSignal | null,
) => Response | Promise<Response>;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

export const apiError = (
  code: string,
  status: number,
  field?: string,
): Response =>
  json(
    {
      code,
      message: code,
      ...(field && { details: [{ path: [field], message: 'refused' }] }),
    },
    status,
  );

/** Like `fetch`: silent until the signal aborts, then rejects with its reason. */
export const silent: Answer = (signal) =>
  new Promise<Response>((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason));
  });

/** An answer that waits until the test lets it go. */
export function held(response: () => Response) {
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  const answer: Answer = async () => {
    await gate;
    return response();
  };
  return { answer, release: () => release() };
}

export interface Request {
  /** The method and the path under the workspace, as "PUT /ai-providers/order". */
  call: string;
  body: unknown;
}

export function createAiServer(initial: AiProvider[] = []) {
  const renumber = (list: AiProvider[]) =>
    list.map((entry, index) => ({ ...entry, priority: index + 1 }));

  const server = {
    providers: initial,
    figures: someFigures(),
    requests: [] as Request[],
    /** Answers that replace the usual ones, by call, the first one first. */
    answers: new Map<string, Answer[]>(),

    next(call: string, answer: Answer) {
      server.answers.set(call, [...(server.answers.get(call) ?? []), answer]);
    },

    /** The calls that change or test profiles. */
    writes: () =>
      server.requests.filter(({ call }) => !call.startsWith('GET ')),
    reads: () =>
      server.requests.filter(({ call }) => call === 'GET /ai-providers').length,

    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
      if (url === '/api/workspaces') {
        return json({
          workspaces: [
            {
              id: WS_ID,
              name: 'Cá nhân',
              currency: 'VND',
              timezone: TIMEZONE,
              monthStartDay: 1,
              role: 'owner',
            },
          ],
        });
      }
      const path = url.replace(`/api/workspaces/${WS_ID}`, '');
      const call = `${method} ${path}`;
      server.requests.push({ call, body });
      const replaced = server.answers.get(call)?.shift();
      if (replaced) return replaced(init?.signal);

      if (call === 'GET /wallets') return json({ wallets });
      if (call === 'GET /categories') return json({ categories });
      if (call === 'GET /merchant-rules') return json({ rules: [] });
      if (call === 'GET /quick-add/parses/figures') return json(server.figures);
      if (path.startsWith('/transactions')) return json({ days: [] });
      if (call === 'GET /ai-providers') {
        return json({ providers: server.providers });
      }
      if (call === 'POST /ai-providers') {
        const { apiKey, ...settings } = body;
        const created = profile(server.providers.length + 1, {
          ...settings,
          keyLast4: apiKey.slice(-4),
        });
        server.providers = [...server.providers, created];
        return json(created, 201);
      }
      if (call === 'PUT /ai-providers/order') {
        server.providers = renumber(
          (body.ids as string[]).map((each) =>
            server.providers.find((entry) => entry.id === each)!,
          ),
        );
        return json({ providers: server.providers });
      }
      if (call === 'POST /ai-providers/test') {
        return json({
          ...lastCall('success', 200),
          result: sampleResult,
        });
      }
      const [, , providerId, action] = path.split('/');
      const stored = server.providers.find((entry) => entry.id === providerId);
      if (!stored) return apiError('NOT_FOUND', 404);
      if (method === 'POST' && action === 'test') {
        server.providers = server.providers.map((entry) =>
          entry === stored
            ? { ...entry, lastCall: lastCall('success', 200) }
            : entry,
        );
        return json({ ...lastCall('success', 200), result: sampleResult });
      }
      if (method === 'PUT') {
        const { apiKey, ...settings } = body;
        const updated = {
          ...stored,
          ...settings,
          ...(apiKey && { keyLast4: apiKey.slice(-4), lastCall: null }),
        };
        server.providers = server.providers.map((entry) =>
          entry === stored ? updated : entry,
        );
        return json(updated);
      }
      if (method === 'DELETE') {
        server.providers = renumber(
          server.providers.filter((entry) => entry !== stored),
        );
        return new Response(null, { status: 204 });
      }
      return apiError('NOT_FOUND', 404);
    },
  };
  return server;
}
