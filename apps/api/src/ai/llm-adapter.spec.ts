import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { parsedTxSchema, type AiProtocol } from '@fintrack/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  callProvider,
  type ParseContext,
  type ProviderSettings,
} from './llm-adapter.js';

const KEY = 'sk-secret-0123456789abcdef';
const CASH = 'abcdef00-0000-4000-8000-000000000001';
const FOOD = 'abcdef00-0000-4000-8000-000000000011';
const SALARY = 'abcdef00-0000-4000-8000-000000000012';
const UNKNOWN = 'abcdef00-0000-4000-8000-000000000099';

const context: ParseContext = {
  items: ['cf 35k momo'],
  today: '2026-11-29',
  // With a field that must not be sent.
  wallets: [{ id: CASH, name: 'MoMo', balance: 123_456_789n } as never],
  categories: [
    { id: FOOD, name: 'Cà phê', kind: 'expense', icon: 'coffee' } as never,
    { id: SALARY, name: 'Lương', kind: 'income' },
  ],
};

const item = (changes: Record<string, unknown> = {}) => ({
  kind: 'expense',
  amount: '35000',
  merchant: 'cf',
  categoryId: FOOD,
  walletId: CASH,
  occurredAt: '2026-11-29',
  split: null,
  confidence: 0.9,
  question: null,
  ...changes,
});

const parsed = (changes: Record<string, unknown> = {}) => ({
  ...item(),
  amount: 35_000n,
  ...changes,
});

/** The values of an option as a strict format writes them. */
const values = (changes: Record<string, unknown> = {}) => ({
  kind: null,
  amount: null,
  merchant: null,
  categoryId: null,
  walletId: null,
  occurredAt: null,
  split: null,
  ...changes,
});

/** What each protocol answers when the model finished with `text`. */
const envelopes: Record<AiProtocol, (text: string) => unknown> = {
  openai: (text) => ({
    choices: [
      {
        finish_reason: 'stop',
        message: {
          role: 'assistant',
          content: text,
          refusal: null,
          reasoning_content: 'thinking',
        },
      },
    ],
  }),
  anthropic: (text) => ({
    stop_reason: 'end_turn',
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text },
    ],
  }),
  gemini: (text) => ({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [{ text: 'thinking', thought: true }, { text }],
        },
      },
    ],
  }),
};

const protocols = ['openai', 'anthropic', 'gemini'] as const;

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
    ),
  );
});

/** What the provider sends back: a status and a body, or nothing at all. */
type Reply = { status?: number; body: unknown; afterMs?: number } | 'silent';

async function provider(...replies: Reply[]) {
  const requests: {
    path: string;
    headers: IncomingHttpHeaders;
    body: Record<string, unknown>;
  }[] = [];
  const server = createServer((request, response) => {
    let text = '';
    request.on('data', (chunk: Buffer) => (text += chunk.toString()));
    request.on('end', () => {
      requests.push({
        path: request.url!,
        headers: request.headers,
        body: JSON.parse(text) as Record<string, unknown>,
      });
      const reply = replies[Math.min(requests.length, replies.length) - 1]!;
      if (reply === 'silent') return;
      setTimeout(() => {
        response.writeHead(reply.status ?? 200, {
          'content-type': 'application/json',
        });
        response.end(
          typeof reply.body === 'string'
            ? reply.body
            : JSON.stringify(reply.body),
        );
      }, reply.afterMs ?? 0);
    });
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const call = (
    settings: Partial<ProviderSettings> = {},
    input: ParseContext = context,
    signal?: AbortSignal,
  ) =>
    callProvider(
      {
        protocol: 'openai',
        baseUrl: `${origin}/base`,
        model: 'model-x',
        temperature: 0.4,
        timeoutMs: 5000,
        ...settings,
      },
      KEY,
      input,
      { allowedOrigins: [origin], signal },
    );
  return { requests, call };
}

/** A call whose answer holds the given items as the model's text. */
async function read(
  items: unknown[],
  input: ParseContext = context,
  text = JSON.stringify({ items }),
) {
  const { call } = await provider({ body: envelopes.openai(text) });
  return call({}, input);
}

describe('T-A1 sends the request of each protocol', () => {
  const user = JSON.stringify({
    today: '2026-11-29',
    wallets: [{ id: CASH, name: 'MoMo' }],
    categories: [
      { id: FOOD, name: 'Cà phê', kind: 'expense' },
      { id: SALARY, name: 'Lương', kind: 'income' },
    ],
    items: ['cf 35k momo'],
  });
  const reply = (protocol: AiProtocol): Reply => ({
    body: envelopes[protocol](JSON.stringify({ items: [item()] })),
  });
  const system = expect.stringContaining('one JSON object');
  const schema = expect.objectContaining({
    type: 'object',
    required: ['items'],
    additionalProperties: false,
  });

  it('OpenAI-compatible', async () => {
    const { requests, call } = await provider(reply('openai'));

    await call({ protocol: 'openai' });

    expect(requests[0]!.path).toBe('/base/chat/completions');
    expect(requests[0]!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(requests[0]!.body).toEqual({
      model: 'model-x',
      temperature: 0.4,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'transactions', strict: true, schema },
      },
    });
  });

  it('Anthropic Messages, without a temperature', async () => {
    const { requests, call } = await provider(reply('anthropic'));

    await call({ protocol: 'anthropic' });

    expect(requests[0]!.path).toBe('/base/v1/messages');
    expect(requests[0]!.headers).toMatchObject({
      'x-api-key': KEY,
      'anthropic-version': '2026-10-21',
    });
    expect(requests[0]!.headers.authorization).toBeUndefined();
    expect(requests[0]!.body).toEqual({
      model: 'model-x',
      max_tokens: 16_000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: { type: 'json_schema', schema } },
    });
  });

  it('Google Gemini, with the key in a header', async () => {
    const { requests, call } = await provider(reply('gemini'));

    await call({ protocol: 'gemini' });

    expect(requests[0]!.path).toBe(
      '/base/v1beta/models/model-x:generateContent',
    );
    expect(requests[0]!.headers['x-goog-api-key']).toBe(KEY);
    expect(requests[0]!.body).toEqual({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        temperature: 0.4,
      },
    });
  });

  it.each(protocols)(
    'sends nothing else of the workspace, and the schema in the prompt: %s',
    async (protocol) => {
      const { requests, call } = await provider(reply(protocol));

      await call({ protocol });

      const sent = JSON.stringify(requests[0]!.body);
      expect(sent).not.toContain('123456789');
      expect(sent).not.toContain('coffee');
      expect(sent).not.toContain(KEY);
      expect(sent).toContain('JSON Schema');
      expect(sent).toContain('additionalProperties');
    },
  );

  it('sends examples in the fields of an answer, and nothing else of them', async () => {
    const { requests, call } = await provider(reply('openai'));
    const corrected = {
      kind: 'expense' as const,
      amount: '105000',
      title: 'lẩu',
      categoryId: FOOD,
      walletId: CASH,
      occurredAt: '2026-11-20',
      split: { totalAmount: '420000', peopleCount: 4 },
    };

    await call(
      {},
      {
        ...context,
        examples: [
          // A row can hold more than the type says.
          {
            text: 'lẩu 420k chia 4',
            corrected: { ...corrected, note: 'riêng tư' } as never,
            createdBy: 'someone',
          } as never,
          { text: 'cf 30k', corrected: { ...corrected, split: null } },
        ],
      },
    );

    const [, message] = requests[0]!.body.messages as { content: string }[];
    const { split, title, ...rest } = corrected;
    expect(message!.content).toBe(
      JSON.stringify({
        ...JSON.parse(user),
        examples: [
          {
            text: 'lẩu 420k chia 4',
            corrected: {
              kind: rest.kind,
              amount: rest.amount,
              merchant: title,
              categoryId: rest.categoryId,
              walletId: rest.walletId,
              occurredAt: rest.occurredAt,
              split,
            },
          },
          {
            text: 'cf 30k',
            corrected: {
              kind: rest.kind,
              amount: rest.amount,
              merchant: title,
              categoryId: rest.categoryId,
              walletId: rest.walletId,
              occurredAt: rest.occurredAt,
              split: null,
            },
          },
        ],
      }),
    );
  });

  it('sends no examples field without an example', async () => {
    const { requests, call } = await provider(reply('openai'));

    await call({}, { ...context, examples: [] });

    const [, message] = requests[0]!.body.messages as { content: string }[];
    expect(message!.content).toBe(user);
  });

  it('keeps the schema inside the limits of the strictest protocol', async () => {
    const { requests, call } = await provider(reply('anthropic'));
    await call({ protocol: 'anthropic' });
    const sent = JSON.stringify(
      (requests[0]!.body.output_config as { format: { schema: unknown } })
        .format.schema,
    );

    // At most 16 union types, and no limit on a length or a number.
    expect(sent.match(/"anyOf"|"type":\[/g)!.length).toBeLessThanOrEqual(16);
    expect(sent).not.toMatch(/minimum|maximum|Length|Items/);
  });
});

describe('T-A2 reads only a finished answer of each protocol', () => {
  const text = JSON.stringify({ items: [item()] });

  it.each(protocols)('reads a finished %s answer', async (protocol) => {
    const { call } = await provider({ body: envelopes[protocol](text) });

    expect(await call({ protocol })).toEqual({
      outcome: 'success',
      httpStatus: 200,
      latencyMs: expect.any(Number),
      items: [parsed()],
    });
  });

  const choice = (changes: object, message: object = {}) => ({
    choices: [
      {
        finish_reason: 'stop',
        message: { content: text, ...message },
        ...changes,
      },
    ],
  });
  const claude = (changes: object) => ({
    stop_reason: 'end_turn',
    content: [{ type: 'text', text }],
    ...changes,
  });
  const gemini = (changes: object) => ({
    candidates: [
      { finishReason: 'STOP', content: { parts: [{ text }] }, ...changes },
    ],
  });

  it.each<[string, AiProtocol, unknown]>([
    ['cut off', 'openai', choice({ finish_reason: 'length' })],
    ['filtered', 'openai', choice({ finish_reason: 'content_filter' })],
    ['unfinished', 'openai', choice({ finish_reason: null })],
    ['a refusal', 'openai', choice({}, { refusal: 'no' })],
    ['without content', 'openai', choice({}, { content: null })],
    ['without choices', 'openai', { choices: [] }],
    ['an error in a 200', 'openai', { ...choice({}), error: { code: 429 } }],
    ['cut off', 'anthropic', claude({ stop_reason: 'max_tokens' })],
    ['a refusal', 'anthropic', claude({ stop_reason: 'refusal' })],
    ['without text', 'anthropic', claude({ content: [] })],
    [
      'only a tool use',
      'anthropic',
      claude({ content: [{ type: 'tool_use', input: {} }] }),
    ],
    ['cut off', 'gemini', gemini({ finishReason: 'MAX_TOKENS' })],
    ['blocked for safety', 'gemini', gemini({ finishReason: 'SAFETY' })],
    [
      'a blocked prompt',
      'gemini',
      { ...gemini({}), promptFeedback: { blockReason: 'SAFETY' } },
    ],
    ['without candidates', 'gemini', { promptFeedback: {} }],
    ['without content', 'gemini', gemini({ content: undefined })],
    [
      'only thoughts',
      'gemini',
      gemini({ content: { parts: [{ text, thought: true }] } }),
    ],
    ['another shape', 'openai', { output: text }],
    ['not JSON', 'openai', 'not json'],
  ])('refuses an answer that is %s (%s)', async (_case, protocol, body) => {
    const { call } = await provider({ body });

    expect(await call({ protocol })).toEqual({
      outcome: 'schema_mismatch',
      httpStatus: 200,
      latencyMs: expect.any(Number),
    });
  });

  it('reads JSON that is inside a Markdown block', async () => {
    const result = await read([], context, '```json\n' + text + '\n```\n');

    expect(result).toMatchObject({ outcome: 'success', items: [parsed()] });
  });
});

describe('T-A3 retries once without the schema after 400 or 422, within one deadline', () => {
  const refused = (status: number): Reply => ({
    status,
    body: { error: { message: 'unsupported' } },
  });
  const good = (protocol: AiProtocol): Reply => ({
    body: envelopes[protocol](JSON.stringify({ items: [item()] })),
  });
  const formats: Record<AiProtocol, string[]> = {
    openai: ['response_format', 'temperature'],
    anthropic: ['output_config', 'temperature'],
    gemini: ['responseJsonSchema', 'temperature'],
  };

  it.each(protocols)('asks %s again with a plain request', async (protocol) => {
    for (const status of [400, 422]) {
      const { requests, call } = await provider(
        refused(status),
        good(protocol),
      );

      expect(await call({ protocol })).toMatchObject({
        outcome: 'success',
        httpStatus: 200,
      });

      expect(requests).toHaveLength(2);
      for (const field of formats[protocol]) {
        expect(JSON.stringify(requests[1]!.body)).not.toContain(`"${field}":`);
      }
    }
  });

  it('keeps asking Gemini for JSON', async () => {
    const { requests, call } = await provider(refused(400), good('gemini'));

    await call({ protocol: 'gemini' });

    expect(requests[1]!.body.generationConfig).toEqual({
      responseMimeType: 'application/json',
    });
  });

  it.each([401, 403, 404, 429, 500, 503])(
    'asks once after %i',
    async (status) => {
      const { requests, call } = await provider(refused(status));

      expect(await call()).toMatchObject({
        outcome: 'http_error',
        httpStatus: status,
      });
      expect(requests).toHaveLength(1);
    },
  );

  it('asks no third time', async () => {
    const { requests, call } = await provider(refused(400));

    expect(await call()).toMatchObject({
      outcome: 'http_error',
      httpStatus: 400,
    });
    expect(requests).toHaveLength(2);
  });

  it('does not ask again after an answer that is not what was asked', async () => {
    const { requests, call } = await provider({ body: envelopes.openai('{}') });

    expect(await call()).toMatchObject({ outcome: 'schema_mismatch' });
    expect(requests).toHaveLength(1);
  });

  it('times out over both attempts together', async () => {
    const { requests, call } = await provider(
      { status: 400, body: {}, afterMs: 300 },
      'silent',
    );
    const startedAt = performance.now();

    const result = await call({ timeoutMs: 500 });

    expect(result).toMatchObject({ outcome: 'timeout', httpStatus: null });
    expect(requests).toHaveLength(2);
    // One timeout for each attempt would end after 800 ms.
    expect(performance.now() - startedAt).toBeLessThan(750);
    expect(result.latencyMs).toBeGreaterThanOrEqual(450);
  });

  it('stops when the caller aborts', async () => {
    const { call } = await provider('silent');
    const caller = new AbortController();
    setTimeout(() => caller.abort(), 50);

    await expect(call({}, context, caller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('T-A4 gives schema_mismatch for what is not asked, and ignores extra fields', () => {
  it.each<[string, string]>([
    ['no item', JSON.stringify({ items: [] })],
    ['one item too many', JSON.stringify({ items: [item(), item()] })],
    ['no items field', JSON.stringify({ result: [item()] })],
    ['a bare list', JSON.stringify([item()])],
    ['an item that is not an object', JSON.stringify({ items: ['cf'] })],
    ['broken JSON', '{"items":['],
    ['prose around JSON', `Here: ${JSON.stringify({ items: [item()] })}`],
    ['nothing but spaces', '   '],
  ])('for %s', async (_case, text) => {
    expect(await read([], context, text)).toMatchObject({
      outcome: 'schema_mismatch',
    });
  });

  it.each<[string, Record<string, unknown>]>([
    ['a transfer', { kind: 'transfer' }],
    ['an amount as a number', { amount: 35000 }],
    ['an amount of "0"', { amount: '0' }],
    ['a date that is not one', { occurredAt: '2026-02-30' }],
    ['a confidence over 1', { confidence: 2 }],
    ['no confidence', { confidence: undefined }],
    ['a long merchant', { merchant: 'a'.repeat(101) }],
    [
      'a question with one option',
      {
        question: { text: 'Nào?', options: [{ label: 'a', values: {} }] },
      },
    ],
    ['a question of another shape', { question: 'which?' }],
  ])('for %s', async (_case, changes) => {
    expect(await read([item(changes)])).toMatchObject({
      outcome: 'schema_mismatch',
    });
  });

  it('ignores fields that were not asked for', async () => {
    const result = await read([item({ note: 'x', balance: '1' })]);

    expect(result).toMatchObject({ outcome: 'success', items: [parsed()] });
    expect(Object.keys((result as { items: object[] }).items[0]!)).toEqual(
      Object.keys(parsed()),
    );
  });
});

describe('T-A5 turns unknown ids and categories of the other kind into null', () => {
  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    [
      'ids that were not sent',
      { categoryId: UNKNOWN, walletId: 'momo' },
      { categoryId: null, walletId: null },
    ],
    [
      'ids that are not text',
      { categoryId: 5, walletId: {} },
      { categoryId: null, walletId: null },
    ],
    ['a wallet id as a category', { categoryId: CASH }, { categoryId: null }],
    [
      'a category of the other kind',
      { categoryId: SALARY },
      { categoryId: null },
    ],
    [
      'capitals in ids and kinds, which are taken',
      {
        kind: 'Expense',
        categoryId: FOOD.toUpperCase(),
        walletId: CASH.toUpperCase(),
      },
      {},
    ],
  ])('%s', async (_case, changes, expected) => {
    expect(await read([item(changes)])).toMatchObject({
      outcome: 'success',
      items: [parsed(expected)],
    });
  });

  it('does the same in the options of a question', async () => {
    const question = {
      text: 'Khoản nào?',
      options: [
        { label: 'Lạ', values: values({ categoryId: UNKNOWN }) },
        { label: 'Thu', values: values({ kind: 'income' }) },
        {
          label: 'Lương',
          values: values({ kind: 'Income', categoryId: SALARY }),
        },
        { label: 'Sai loại', values: values({ categoryId: SALARY }) },
      ],
    };

    const result = await read([item({ question })]);

    expect(result).toMatchObject({ outcome: 'success' });
    const [first] = (result as { items: unknown[] }).items;
    expect(first).toEqual(
      parsed({
        question: {
          text: 'Khoản nào?',
          options: [
            { label: 'Lạ', values: { categoryId: null } },
            // It would keep the item's expense category.
            { label: 'Thu', values: { kind: 'income', categoryId: null } },
            {
              label: 'Lương',
              values: { kind: 'income', categoryId: SALARY },
            },
            { label: 'Sai loại', values: { categoryId: null } },
          ],
        },
      }),
    );
    expect(() => parsedTxSchema.encode(first as never)).not.toThrow();
  });
});

describe('T-A6 sets the amounts of split items itself', () => {
  const split = (totalAmount: string, peopleCount: number) => ({
    totalAmount,
    peopleCount,
  });
  const ask = (options: Record<string, unknown>[]) => ({
    text: '“chia 4” nghĩa là gì?',
    options: options.map((changes, index) => ({
      label: `Lựa chọn ${index}`,
      values: values(changes),
    })),
  });

  it.each(['0', '1', 'abc', null])(
    'whatever amount %s was sent with a split',
    async (amount) => {
      expect(
        await read([item({ amount, split: split('420000', 4) })]),
      ).toMatchObject({
        outcome: 'success',
        items: [
          {
            amount: 105_000n,
            split: { totalAmount: 420_000n, peopleCount: 4 },
          },
        ],
      });
    },
  );

  it('gives the total to the choice without a split', async () => {
    const question = ask([
      { split: split('420000', 4), amount: '1' },
      { amount: '0' },
    ]);

    expect(await read([item({ amount: '999', question })])).toMatchObject({
      outcome: 'success',
      items: [
        {
          amount: 420_000n,
          split: null,
          question: {
            options: [
              { values: { amount: 105_000n } },
              { values: { amount: 420_000n } },
            ],
          },
        },
      ],
    });
  });

  it('drops the split, the question, and the amount for a share of 0', async () => {
    expect(await read([item({ split: split('3', 4) })])).toMatchObject({
      outcome: 'success',
      items: [{ amount: null, split: null, question: null }],
    });
  });

  it.each<[string, Record<string, unknown>]>([
    [
      'two totals',
      {
        split: split('420000', 4),
        question: ask([{ split: split('400000', 4) }, {}]),
      },
    ],
    [
      'a split of an income',
      { kind: 'income', categoryId: SALARY, split: split('420000', 4) },
    ],
    [
      'an option that gives an income a split',
      {
        question: ask([{ kind: 'income', split: split('420000', 4) }, {}]),
      },
    ],
    ['one person', { split: split('420000', 1) }],
    ['a total of "0"', { split: split('0', 4) }],
  ])('refuses %s', async (_case, changes) => {
    expect(await read([item(changes)])).toMatchObject({
      outcome: 'schema_mismatch',
    });
  });
});

describe('T-A7 refuses output that holds the key', () => {
  const question = (text: string, label: string) => ({
    text,
    options: [
      { label, values: values() },
      { label: 'b', values: values() },
    ],
  });

  it.each<[string, string]>([
    ['the merchant', JSON.stringify({ items: [item({ merchant: KEY })] })],
    [
      'a longer merchant',
      JSON.stringify({ items: [item({ merchant: `key:${KEY}!` })] }),
    ],
    [
      'a question',
      JSON.stringify({ items: [item({ question: question(KEY, 'a') })] }),
    ],
    [
      'an option label',
      JSON.stringify({ items: [item({ question: question('?', KEY) })] }),
    ],
    ['an ignored field', JSON.stringify({ items: [item()], note: KEY })],
    ['the name of a field', JSON.stringify({ items: [item({ [KEY]: 1 })] })],
    [
      'an id, which would become null',
      JSON.stringify({ items: [item({ categoryId: KEY })] }),
    ],
    [
      'text written with escapes',
      JSON.stringify({ items: [item({ merchant: KEY })] }).replace(
        'sk-',
        '\\u0073k-',
      ),
    ],
  ])('in %s', async (_case, text) => {
    expect(await read([], context, text)).toEqual({
      outcome: 'schema_mismatch',
      httpStatus: 200,
      latencyMs: expect.any(Number),
    });
  });

  it('reads an answer nested deeper than the stack without failing', async () => {
    const deep = `{"items":[],"x":${'['.repeat(200_000)}${']'.repeat(200_000)}}`;

    expect(await read([], context, deep)).toMatchObject({
      outcome: 'schema_mismatch',
    });
  });
});

describe('T-A10 stays quick on any answer within the size limit', () => {
  const MIB = 1024 * 1024;
  const repeat = <T>(count: number, value: T): T[] =>
    Array.from({ length: count }, () => value);
  const asked = (options: unknown[]) =>
    JSON.stringify({
      items: [item({ question: { text: '?', options } })],
    });
  const finished = (content: string) => envelopes.openai(content);

  // Each is close to 1 MiB, and none of them is an answer.
  it.each<[string, AiProtocol, () => unknown]>([
    [
      'a block that opens and then has only line breaks',
      'openai',
      () => finished('```' + '\n'.repeat(MIB / 2 - 200) + 'x'),
    ],
    [
      'a block of line breaks that closes',
      'openai',
      () => finished('```' + '\n'.repeat(MIB / 2 - 200) + 'x\n```'),
    ],
    ['many marks of a block', 'openai', () => finished('```\n'.repeat(1e5))],
    ['many choices', 'openai', () => ({ choices: repeat(3e5, {}) })],
    [
      'many Anthropic blocks',
      'anthropic',
      () => ({ stop_reason: 'end_turn', content: repeat(3e5, {}) }),
    ],
    [
      'many Gemini parts',
      'gemini',
      () => ({
        candidates: [
          { finishReason: 'STOP', content: { parts: repeat(5e5, 1) } },
        ],
      }),
    ],
    [
      'many Gemini candidates',
      'gemini',
      () => ({ candidates: repeat(5e5, 1) }),
    ],
    [
      'many items',
      'openai',
      () => finished(JSON.stringify({ items: repeat(3e5, {}) })),
    ],
    ['many options', 'openai', () => finished(asked(repeat(1.5e5, {})))],
    [
      'many options with values',
      'openai',
      () => finished(asked(repeat(2.5e4, { label: 1, values: { kind: 1 } }))),
    ],
    [
      'many fields in an option',
      'openai',
      () =>
        finished(
          asked(
            repeat(2, {
              values: Object.fromEntries(
                Array.from({ length: 3e4 }, (_v, n) => [`k${n}`, 0]),
              ),
            }),
          ),
        ),
    ],
    [
      'many fields in an item',
      'openai',
      () =>
        finished(
          JSON.stringify({
            items: [
              Object.fromEntries(
                Array.from({ length: 8e4 }, (_v, n) => [`k${n}`, 0]),
              ),
            ],
          }),
        ),
    ],
  ])('%s', async (_case, protocol, body) => {
    const text = JSON.stringify(body());
    expect(Buffer.byteLength(text)).toBeGreaterThan(300_000);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(MIB);
    const { call } = await provider({ body: text });

    const result = await call({ protocol });

    expect(result).toMatchObject({
      outcome: 'schema_mismatch',
      httpStatus: 200,
    });
    // Generous for a slow machine: a quadratic read takes over a minute.
    expect(result.latencyMs).toBeLessThan(2000);
  });

  it('takes as many options as an item may have, and no more', async () => {
    const options = (count: number) =>
      Array.from({ length: count }, (_value, n) => ({
        label: `${n}`,
        values: values({ merchant: `${n}` }),
      }));
    const question = (count: number) => ({
      text: '?',
      options: options(count),
    });

    expect(await read([item({ question: question(4) })])).toMatchObject({
      outcome: 'success',
    });
    expect(await read([item({ question: question(5) })])).toMatchObject({
      outcome: 'schema_mismatch',
    });
  });

  it('reads the text among entries that hold none', async () => {
    const text = JSON.stringify({ items: [item()] });
    const { call } = await provider({
      body: {
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [null, 1, { inlineData: {} }, { text }] },
          },
        ],
      },
    });

    expect(await call({ protocol: 'gemini' })).toMatchObject({
      outcome: 'success',
    });
  });
});

describe('T-A8 reads several items in order', () => {
  it('gives each item its own answer', async () => {
    const input = { ...context, items: ['cf 35k', 'lương 20tr', 'grab ?'] };

    const result = await read(
      [
        item(),
        item({
          kind: 'income',
          amount: '20000000',
          merchant: 'lương',
          categoryId: SALARY,
        }),
        item({ amount: null, merchant: '  ', categoryId: null }),
      ],
      input,
    );

    expect(result).toMatchObject({
      outcome: 'success',
      items: [
        { amount: 35_000n, categoryId: FOOD },
        { amount: 20_000_000n, categoryId: SALARY, kind: 'income' },
        { amount: null, merchant: null, categoryId: null },
      ],
    });
  });
});

describe('T-A9 takes only a plain Gemini model name into the path', () => {
  it('strips one "models/"', async () => {
    const { requests, call } = await provider({
      body: envelopes.gemini(JSON.stringify({ items: [item()] })),
    });

    await call({ protocol: 'gemini', model: 'models/gemini-3.6-flash' });

    expect(requests[0]!.path).toBe(
      '/base/v1beta/models/gemini-3.6-flash:generateContent',
    );
  });

  it.each([
    '.',
    '..',
    'models/..',
    'models/',
    'models/models/x',
    'a/b',
    '../x',
    'x?key=1',
    'x#y',
    'x%2f..',
    'x:streamGenerateContent',
  ])('sends nothing for the model %s', async (model) => {
    const { requests, call } = await provider({ body: {} });

    expect(await call({ protocol: 'gemini', model })).toEqual({
      outcome: 'refused_address',
      httpStatus: null,
      latencyMs: expect.any(Number),
    });
    expect(requests).toEqual([]);
  });
});

describe('the prompt follows the language of the user (ADR-091)', () => {
  async function sent(language?: 'vi' | 'en') {
    const { requests, call } = await provider({
      body: envelopes.openai(JSON.stringify({ items: [item()] })),
    });
    await call({}, { ...context, language });
    const messages = requests[0]!.body.messages as { content: string }[];
    return { system: messages[0]!.content, user: messages[1]!.content };
  }

  it('asks in Vietnamese for vi and for no language alike', async () => {
    const vietnamese = await sent('vi');

    expect(await sent()).toEqual(vietnamese);
    expect(vietnamese.system).toContain('mostly in Vietnamese');
    expect(vietnamese.system).toContain('a short question in Vietnamese');
    expect(vietnamese.system).toContain(
      '"35k" is "35000", "2tr5" is "2500000", and "3 củ" is "3000000".',
    );
    expect(vietnamese.system).not.toContain('150,000');
  });

  it('asks in English, with the English amounts, over the same input', async () => {
    const english = await sent('en');

    expect(english.system).toContain('a short question in English');
    expect(english.system).toContain('"2.5m" and "2,5m" are "2500000"');
    expect(english.system).toContain('"150,000" is "150000"');
    expect(english.user).toBe((await sent('vi')).user);
  });
});
