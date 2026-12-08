import { createMemoryHistory } from '@tanstack/react-router';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import { BASE_URL_DROPPED, CHAIN_NOTE, GONE, STALE_LIST } from './copy.js';
import {
  apiError,
  createAiServer,
  held,
  json,
  lastCall,
  profile,
  someFigures,
  type Answer,
} from './test-api.js';

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: { user: { id: 'u1', name: 'Minh Anh', email: 'a@example.com' } },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
  },
}));

let server: ReturnType<typeof createAiServer>;

const THREE = () => [
  profile(1, { name: 'Claude', protocol: 'anthropic' }),
  profile(2, { name: 'Gemini', protocol: 'gemini' }),
  profile(3, { name: 'OpenRouter' }),
];

const COLUMN = 200;

// jsdom lays nothing out, and the keyboard sensor needs places to move between:
// each entry of the chain gets a column of its own.
function layOutTheChain() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const entry = this.closest('ol > li');
      const index = entry
        ? Array.from(entry.parentElement!.children).indexOf(entry)
        : 0;
      return new DOMRect(index * COLUMN, 0, COLUMN - 10, 100);
    },
  );
}

beforeEach(() => {
  server = createAiServer(THREE());
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  layOutTheChain();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(path = '/settings/ai-providers') {
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: [path] }),
  );
  render(<App router={router} />);
  // By label, as an open form hides the page behind it.
  await screen.findByLabelText('Thứ tự dự phòng');
  return router;
}

const chain = () => screen.getByRole('list', { name: 'Thứ tự dự phòng' });
const chainNames = () =>
  within(chain())
    .getAllByRole('listitem')
    .map((entry) => entry.textContent);
const handleOf = (name: string) =>
  within(chain()).getByRole('button', { name: new RegExp(name) });
const row = (name: string) =>
  within(screen.getByRole('list', { name: 'Nhà cung cấp đã thêm' })).getByRole(
    'listitem',
    { name },
  );
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const FIGURES = 'GET /quick-add/parses/figures';
const figuresShown = () =>
  screen.findByRole('region', { name: 'Số liệu trong tháng' });
const cardsOf = (region: HTMLElement) =>
  within(region)
    .getAllByRole('heading')
    .map((heading) =>
      Array.from(heading.parentElement!.children, (line) => line.textContent),
    );
const follows = (first: Element, second: Element) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

/** One tick, after which the keyboard sensor listens for the next key. */
const tick = () => act(() => new Promise<void>((done) => setTimeout(done)));

async function press(target: Element, code: string) {
  await act(async () => {
    fireEvent.keyDown(target, { code, key: code === 'Space' ? ' ' : code });
  });
  await tick();
}

/** Picks a profile up with the keyboard, moves it, and puts it down. */
async function dragWithKeys(name: string, ...arrows: string[]) {
  const handle = handleOf(name);
  handle.focus();
  await press(handle, 'Space');
  for (const arrow of arrows) await press(handle, arrow);
  await press(handle, 'Space');
}

describe('S07, the list', () => {
  it('shows the chain in order with the rule engine last, which cannot move', async () => {
    await open();

    const entries = within(chain()).getAllByRole('listitem');
    expect(entries.map((entry) => entry.textContent)).toEqual([
      '1ClaudeChưa kiểm tra',
      '2GeminiChưa kiểm tra',
      '3OpenRouterChưa kiểm tra',
      'Bộ quy tắc có sẵnLuôn chạy được',
    ]);
    const rules = entries[3]!;
    expect(within(rules).queryAllByRole('button')).toEqual([]);
    expect(rules.querySelector('[aria-roledescription]')).toBeNull();
    expect(handleOf('Claude').getAttribute('aria-roledescription')).toBe(
      'mục kéo được',
    );
  });

  it('shows each profile with the last four characters of its key only', async () => {
    await open();

    const claude = row('Claude');
    expect(claude.textContent).toContain('Anthropic Messages');
    expect(claude.textContent).toContain('model-1');
    expect(claude.textContent).toContain('•••• 0001');
    expect(claude.textContent).toContain('https://api.openai.com/v1');
    expect(
      screen.getByText('Đang dùng 3 trên tối đa 5 nhà cung cấp'),
    ).toBeTruthy();
  });

  it('tells how a parse goes down the chain, with the limit of the whole', async () => {
    await open();

    expect(document.body.textContent).toContain(
      `${CHAIN_NOTE} Bộ quy tắc hiểu`,
    );
    expect(CHAIN_NOTE).toContain('Cả chuỗi chờ tối đa 45 giây');
    // Not the fixed 15 seconds of the canvas, nor what quick add did before.
    expect(document.body.textContent).not.toMatch(
      /15 giây sau|chỉ dùng bộ quy tắc/,
    );
  });

  it('holds its own header, without the settings card or the bell', async () => {
    await open();

    const main = within(screen.getByRole('main'));
    expect(
      main.getByRole('heading', { level: 1, name: 'Nhà cung cấp AI' }),
    ).toBeTruthy();
    // Search and the bell are the side's from 768px (ADR-084).
    expect(main.queryByRole('button', { name: /^Tìm kiếm/ })).toBeNull();
    expect(main.queryByRole('button', { name: /^Thông báo/ })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Cài đặt' })).toBeNull();
    expect(screen.getByRole('main').textContent).toContain('Google Gemini.');
  });

  it('adds a transaction from its header below 1024px', async () => {
    vi.stubGlobal('innerWidth', 900);
    await open();

    expect(
      within(screen.getByRole('main')).getByRole('button', {
        name: 'Thêm giao dịch',
      }),
    ).toBeTruthy();
  });

  it('offers a profile and tells the way when there is none', async () => {
    server.providers = [];
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/settings/ai-providers'] }),
    );
    render(<App router={router} />);

    expect(
      await screen.findByRole('heading', { name: 'Chưa kết nối AI' }),
    ).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Thứ tự dự phòng' })).toBeNull();
    for (const step of ['Lấy API key', 'Gõ như nhắn tin']) {
      expect(screen.getByRole('heading', { name: step })).toBeTruthy();
    }
    await figuresShown();

    const adds = screen.getAllByRole('button', { name: 'Thêm nhà cung cấp' });
    expect(adds).toHaveLength(2);
    await userEvent.setup().click(adds[1]!);
    expect(
      await screen.findByRole('dialog', { name: 'Thêm nhà cung cấp' }),
    ).toBeTruthy();
  });

  it('keeps its header, with add off, from loading to loaded', async () => {
    const waiting = held(() => json({ providers: server.providers }));
    server.next('GET /ai-providers', waiting.answer);
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/settings/ai-providers'] }),
    );
    render(<App router={router} />);
    await figuresShown();
    const title = screen.getByRole('heading', { level: 1 });
    const add = button('Thêm nhà cung cấp');
    expect(add.disabled).toBe(true);
    expect(screen.getByRole('status', { name: 'Đang tải' })).toBeTruthy();

    waiting.release();

    await screen.findByRole('list', { name: 'Thứ tự dự phòng' });
    expect(title.isConnected).toBe(true);
    expect(add.isConnected).toBe(true);
    expect(add.disabled).toBe(false);
  });

  it('allows five profiles and no more', async () => {
    server.providers = [1, 2, 3, 4, 5].map((n) => profile(n));
    await open();

    expect(button('Thêm nhà cung cấp').disabled).toBe(true);
    expect(screen.getByText('Tối đa 5 nhà cung cấp')).toBeTruthy();
  });

  it('offers to read the list again after a failure', async () => {
    const user = userEvent.setup();
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    const router = createAppRouter(
      createMemoryHistory({ initialEntries: ['/settings/ai-providers'] }),
    );
    render(<App router={router} />);

    const alert = await screen.findByRole('alert', {}, { timeout: 8000 });
    expect(alert.textContent).toContain('Không tải được danh sách');
    server.answers.clear();
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));

    expect(
      await screen.findByRole('list', { name: 'Thứ tự dự phòng' }),
    ).toBeTruthy();
  }, 15_000);
});

describe('S07, the order of the chain', () => {
  it('sends every id in the dropped order, and shows it at once', async () => {
    const order = held(() => json({ providers: server.providers }));
    server.next('PUT /ai-providers/order', order.answer);
    await open();

    await dragWithKeys('OpenRouter', 'ArrowLeft', 'ArrowLeft');

    const [claude, gemini, router] = THREE();
    expect(server.writes()).toEqual([
      {
        call: 'PUT /ai-providers/order',
        body: { ids: [router!.id, claude!.id, gemini!.id] },
      },
    ]);
    expect(chainNames()[0]).toContain('OpenRouter');
    expect(chainNames()[3]).toContain('Bộ quy tắc');
    await act(async () => order.release());
  });

  it('keeps the new order once the API has taken it', async () => {
    await open();

    await dragWithKeys('Gemini', 'ArrowLeft');

    await waitFor(() => expect(server.reads()).toBe(2));
    expect(chainNames().map((text) => text!.slice(0, 7))).toEqual([
      '1Gemini',
      '2Claude',
      '3OpenRo',
      'Bộ quy ',
    ]);
  });

  it('keeps an order that the API took when the list cannot be read again', async () => {
    await open();
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));

    await dragWithKeys('Gemini', 'ArrowLeft');

    expect(
      await screen.findByText(
        'Không tải được danh sách nhà cung cấp.',
        {},
        { timeout: 8000 },
      ),
    ).toBeTruthy();
    expect(chainNames()[0]).toContain('Gemini');
  }, 15_000);

  it('sends nothing for a drag that is cancelled or goes nowhere', async () => {
    await open();

    const handle = handleOf('Gemini');
    handle.focus();
    await press(handle, 'Space');
    await press(handle, 'ArrowLeft');
    await press(handle, 'Escape');
    await dragWithKeys('Gemini');

    expect(server.writes()).toEqual([]);
    expect(chainNames()[1]).toContain('Gemini');
  });

  it('cannot be dragged while a change is on its way', async () => {
    const user = userEvent.setup();
    const [claude] = THREE();
    const toggle = held(() => json(claude));
    server.next(`PUT /ai-providers/${claude!.id}`, toggle.answer);
    await open();

    await user.click(screen.getByRole('switch', { name: 'Bật Claude' }));

    expect(handleOf('Gemini').getAttribute('aria-disabled')).toBe('true');
    expect(button('Thêm nhà cung cấp').disabled).toBe(true);
    expect(button('Sửa Gemini').disabled).toBe(true);
    await dragWithKeys('Gemini', 'ArrowLeft');
    expect(server.writes().map(({ call }) => call)).toEqual([
      `PUT /ai-providers/${claude!.id}`,
    ]);

    await act(async () => toggle.release());
    await waitFor(() =>
      expect(handleOf('Gemini').getAttribute('aria-disabled')).toBe('false'),
    );
  });

  it.each<[string, Answer]>([
    ['400', () => apiError('VALIDATION_FAILED', 400, 'ids')],
    ['404', () => apiError('NOT_FOUND', 404)],
    ['409', () => apiError('CONFLICT', 409)],
  ])(
    'reads the list again after a %s for a stale order, and says why',
    async (_status, answer) => {
      server.next('PUT /ai-providers/order', answer);
      await open();
      // Added in another tab since the list was read.
      server.providers = [...THREE(), profile(4, { name: 'Mới thêm' })];

      await dragWithKeys('Gemini', 'ArrowLeft');

      expect((await screen.findByRole('alert')).textContent).toBe(STALE_LIST);
      expect(chainNames().map((text) => text!.slice(0, 5))).toEqual([
        '1Clau',
        '2Gemi',
        '3Open',
        '4Mới ',
        'Bộ qu',
      ]);
    },
  );

  it('goes back to the stored order when no answer comes', async () => {
    server.next('PUT /ai-providers/order', () =>
      Promise.reject(new TypeError('offline')),
    );
    await open();

    await dragWithKeys('Gemini', 'ArrowLeft');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    );
    expect(chainNames()[0]).toContain('Claude');
    expect(server.reads()).toBe(2);
  });
});

describe('S07, turning a profile on and off', () => {
  it('sends every setting but the key, once for a double press', async () => {
    await open();
    const claude = screen.getByRole('switch', { name: 'Bật Claude' });

    // Both before the screen is drawn again.
    act(() => {
      fireEvent.click(claude);
      fireEvent.click(claude);
    });

    await waitFor(() =>
      expect(claude.getAttribute('aria-checked')).toBe('false'),
    );
    expect(server.writes()).toEqual([
      {
        call: `PUT /ai-providers/${THREE()[0]!.id}`,
        body: {
          protocol: 'anthropic',
          name: 'Claude',
          baseUrl: 'https://api.openai.com/v1',
          model: 'model-1',
          temperature: 0.2,
          timeoutMs: 15_000,
          enabled: false,
        },
      },
    ]);
    expect(within(chain()).getByText('Đã tắt')).toBeTruthy();
  });

  it.each<[string, Answer, string]>([
    ['a profile that is gone', () => apiError('NOT_FOUND', 404), GONE],
    [
      'a base URL that the server no longer allows',
      () => apiError('VALIDATION_FAILED', 400, 'baseUrl'),
      `Claude: ${BASE_URL_DROPPED}`,
    ],
    [
      'no connection',
      () => Promise.reject(new TypeError('offline')),
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    ],
    [
      'no answer in time',
      () => Promise.reject(new DOMException('late', 'TimeoutError')),
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    ],
  ])('explains %s and reads the list again', async (_case, answer, message) => {
    const user = userEvent.setup();
    server.next(`PUT /ai-providers/${THREE()[0]!.id}`, answer);
    await open();

    await user.click(screen.getByRole('switch', { name: 'Bật Claude' }));

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(server.reads()).toBe(2);
    expect(
      (screen.getByRole('switch', { name: 'Bật Claude' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('unlocks the screen when the server stays silent', async () => {
    // The 20-second limit, brought down so that the test need not wait for it.
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const asked = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => timeout(50));
    const user = userEvent.setup();
    await open();
    server.next(
      `PUT /ai-providers/${THREE()[0]!.id}`,
      (signal) =>
        new Promise<Response>((_resolve, reject) => {
          // As a browser does. In jsdom the signal's own reason comes from
          // Node, which has another `DOMException` than the page.
          signal?.addEventListener('abort', () =>
            reject(new DOMException('late', 'TimeoutError')),
          );
        }),
    );

    await user.click(screen.getByRole('switch', { name: 'Bật Claude' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không kết nối được. Kiểm tra mạng rồi thử lại.',
    );
    expect(asked).toHaveBeenCalledWith(20_000);
    expect(button('Sửa Claude').disabled).toBe(false);
  });
});

describe('S07, the row switch while the form of that profile is open', () => {
  const claudePath = () => `PUT /ai-providers/${THREE()[0]!.id}`;
  async function edit() {
    const router = createAppRouter(
      createMemoryHistory({
        initialEntries: [`/settings/ai-providers?provider=${THREE()[0]!.id}`],
      }),
    );
    render(<App router={router} />);
    await screen.findByRole('switch', { name: 'Bật' });
  }
  // The dialog covers the list; a change of a row still reaches the form, as
  // one from another device does.
  const rowSwitch = (name = 'Claude') =>
    screen.getByRole('switch', {
      name: `Bật ${name}`,
      hidden: true,
    }) as HTMLButtonElement;
  const pressRow = async (name?: string) => {
    fireEvent.click(rowSwitch(name));
    await tick();
  };
  const formSwitch = () => screen.getByRole('switch', { name: 'Bật' });
  const nameField = () =>
    screen.getByRole('textbox', { name: 'Tên hiển thị' }) as HTMLInputElement;
  const shows = (target: () => HTMLElement, on: boolean) =>
    waitFor(() =>
      expect(target().getAttribute('aria-checked')).toBe(String(on)),
    );
  /** The row switch is free again once the list has been read. */
  const settled = () => waitFor(() => expect(rowSwitch().disabled).toBe(false));

  async function save() {
    const before = server.writes().length;
    await userEvent.setup().click(button('Lưu'));
    await waitFor(() => expect(server.writes()).toHaveLength(before + 1));
    return server.writes().at(-1)!;
  }

  it.each([
    ['off', true],
    ['on', false],
  ])(
    'is followed by the form when it turns the profile %s',
    async (_way, wasOn) => {
      const user = userEvent.setup();
      server.providers = [
        profile(1, { name: 'Claude', protocol: 'anthropic', enabled: wasOn }),
      ];
      await edit();
      await user.clear(nameField());
      await user.type(nameField(), 'Claude mới');

      await pressRow();

      await shows(formSwitch, !wasOn);
      await settled();
      expect(nameField().value).toBe('Claude mới');
      expect(await save()).toMatchObject({
        call: claudePath(),
        body: { name: 'Claude mới', enabled: !wasOn },
      });
    },
  );

  it('wins over a choice made with the switch of the form', async () => {
    const user = userEvent.setup();
    await edit();

    await user.click(formSwitch());
    await pressRow();
    await shows(rowSwitch, false);
    await settled();
    await pressRow();
    await shows(rowSwitch, true);
    await settled();

    await shows(formSwitch, true);
    expect((await save()).body).toMatchObject({ enabled: true });
  });

  it('is not undone by a save when the list cannot be read again', async () => {
    await edit();
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));

    await pressRow();

    await screen.findByText(
      'Không tải được danh sách nhà cung cấp.',
      {},
      { timeout: 8000 },
    );
    await settled();
    await shows(rowSwitch, false);
    await shows(formSwitch, false);
    expect((await save()).body).toMatchObject({ enabled: false });
  });

  it.each<[string, () => Promise<void>]>([
    [
      'a test reads the list again',
      async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Kiểm tra Claude', hidden: true }),
        );
        await waitFor(() => expect(server.reads()).toBe(2));
      },
    ],
    [
      'another profile is switched',
      async () => {
        await pressRow('Gemini');
        await shows(() => rowSwitch('Gemini'), false);
      },
    ],
    [
      'the row switch is refused',
      async () => {
        server.next(claudePath(), () => apiError('INTERNAL_ERROR', 500));
        await pressRow();
        await screen.findByRole('alert');
      },
    ],
  ])('leaves a choice made in the form when %s', async (_case, happens) => {
    const user = userEvent.setup();
    await edit();
    await user.click(formSwitch());

    await happens();
    await settled();

    await shows(formSwitch, false);
    expect((await save()).body).toMatchObject({ enabled: false });
  });

  it('is followed when the change was made somewhere else', async () => {
    await edit();
    server.providers = server.providers.map((entry, index) =>
      index === 0 ? { ...entry, enabled: false } : entry,
    );

    // Anything that reads the list again.
    fireEvent.click(
      screen.getByRole('button', { name: 'Kiểm tra Gemini', hidden: true }),
    );

    await shows(formSwitch, false);
    await settled();
    expect((await save()).body).toMatchObject({ enabled: false });
  });
});

describe('S07, a save from the form when the list cannot be read again', () => {
  /** The two reads that follow a change both fail. */
  const loseTheList = () => {
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    server.next('GET /ai-providers', () => apiError('INTERNAL_ERROR', 500));
  };
  const listFailed = () =>
    screen.findByText(
      'Không tải được danh sách nhà cung cấp.',
      {},
      { timeout: 8000 },
    );

  it('leaves the list and a reopened form with what was saved', async () => {
    const user = userEvent.setup();
    await open(`/settings/ai-providers?provider=${THREE()[0]!.id}`);
    loseTheList();
    await user.click(screen.getByRole('switch', { name: 'Bật' }));

    await user.click(button('Lưu'));
    await listFailed();
    await waitFor(() => expect(button('Sửa Claude').disabled).toBe(false));

    expect(
      screen
        .getByRole('switch', { name: 'Bật Claude' })
        .getAttribute('aria-checked'),
    ).toBe('false');
    await user.click(button('Sửa Claude'));
    await user.type(
      await screen.findByRole('textbox', { name: 'Tên hiển thị' }),
      ' 2',
    );
    await user.click(button('Lưu'));
    await waitFor(() => expect(server.writes()).toHaveLength(2));
    expect(server.writes()[1]!.body).toMatchObject({
      name: 'Claude 2',
      enabled: false,
    });
  });

  it('shows a new profile at the end of the chain', async () => {
    const user = userEvent.setup();
    server.providers = [profile(1, { name: 'Claude' })];
    await open('/settings/ai-providers?provider=new');
    loseTheList();
    await user.type(
      screen.getByRole('textbox', { name: 'Tên hiển thị' }),
      'Mới thêm',
    );
    await user.type(screen.getByLabelText('API key'), 'sk-new-0123456789');
    await user.type(screen.getByRole('textbox', { name: 'Model' }), 'm');

    await user.click(button('Lưu và thêm vào cuối chuỗi'));
    await listFailed();

    expect(chainNames().map((text) => text!.slice(0, 5))).toEqual([
      '1Clau',
      '2Mới ',
      'Bộ qu',
    ]);
    expect(row('Mới thêm').textContent).toContain('•••• 6789');
  });
});

describe('S07, testing a saved profile', () => {
  const path = () => `POST /ai-providers/${THREE()[1]!.id}/test`;

  it('tests once for a double press, and shows the new status', async () => {
    await open();
    const test = button('Kiểm tra Gemini');

    act(() => {
      fireEvent.click(test);
      fireEvent.click(test);
    });

    await waitFor(() =>
      expect(row('Gemini').textContent).toContain('Hoạt động · 0,6 giây'),
    );
    expect(server.writes()).toEqual([{ call: path(), body: undefined }]);
  });

  it('shows a loading button until the answer, and the others stay usable', async () => {
    const answer = held(() => json({ ...lastCall('timeout'), result: null }));
    server.next(path(), answer.answer);
    const user = userEvent.setup();
    await open();

    await user.click(button('Kiểm tra Gemini'));

    expect(button('Kiểm tra Gemini').getAttribute('aria-busy')).toBe('true');
    expect(button('Kiểm tra Claude').disabled).toBe(false);
    await act(async () => answer.release());
    await waitFor(() => expect(button('Kiểm tra Gemini').disabled).toBe(false));
  });

  it.each<[string, Answer, string]>([
    [
      'too many tests',
      () => apiError('RATE_LIMITED', 429),
      'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    ],
    [
      'a server without a master key',
      () => apiError('AI_KEYS_UNAVAILABLE', 409),
      'Chưa thể lưu hay dùng API key. Máy chủ chưa được cấu hình khóa mã hóa.',
    ],
    ['a profile that is gone', () => apiError('NOT_FOUND', 404), GONE],
    [
      'an answer that is not a test result',
      () => json({ outcome: 'boom' }),
      'Đã xảy ra lỗi. Vui lòng thử lại.',
    ],
  ])('explains %s', async (_case, answer, message) => {
    const user = userEvent.setup();
    server.next(path(), answer);
    await open();

    await user.click(button('Kiểm tra Gemini'));

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(button('Kiểm tra Gemini').disabled).toBe(false);
  });
});

describe('S07, a failed profile', () => {
  it.each([
    [
      lastCall('http_error', 401),
      'Lỗi 401',
      'OpenRouter trả về lỗi 401',
      'API key không hợp lệ, hết hạn hoặc bị thu hồi.',
      'Cập nhật key',
    ],
    [
      lastCall('timeout'),
      'Quá thời gian',
      'OpenRouter: Quá thời gian',
      'Không trả lời trong 15 giây.',
      'Sửa',
    ],
    [
      lastCall('key_unreadable'),
      'Cần nhập lại key',
      'OpenRouter: Cần nhập lại key',
      'Máy chủ không đọc được key đã lưu. Nhập lại API key.',
      'Cập nhật key',
    ],
  ])(
    'shows %j in its row, its card, and a notice',
    async (call, pill, title, text, action) => {
      server.providers = [THREE()[0]!, { ...THREE()[2]!, lastCall: call }];
      await open();

      expect(row('OpenRouter').textContent).toContain(pill);
      expect(chainNames()[1]).toContain(pill);
      const notice = screen.getByRole('region', {
        name: 'Nhà cung cấp đang lỗi',
      });
      expect(notice.textContent).toContain(title);
      expect(notice.textContent).toContain(text);
      expect(within(notice).getByRole('button', { name: action })).toBeTruthy();
    },
  );

  it.each<[string, boolean, boolean, string]>([
    [
      'those that are on after it',
      true,
      true,
      'Khi nó lỗi, các lượt nhập chuyển sang Hồ sơ 3 và Hồ sơ 4, sau đó là bộ quy tắc.',
    ],
    [
      'only the one that is on',
      false,
      true,
      'Khi nó lỗi, các lượt nhập chuyển sang Hồ sơ 4, sau đó là bộ quy tắc.',
    ],
    [
      'the rule engine with none left',
      false,
      false,
      'Khi nó lỗi, các lượt nhập dùng bộ quy tắc.',
    ],
  ])('says where parses go: %s', async (_case, third, fourth, next) => {
    server.providers = [
      // On, before the failing one: no parse moves back to it.
      profile(1, { lastCall: lastCall('success', 200) }),
      profile(2, { lastCall: lastCall('timeout') }),
      profile(3, { enabled: third }),
      profile(4, { enabled: fourth }),
    ];
    await open();

    const notice = screen.getByRole('region', {
      name: 'Nhà cung cấp đang lỗi',
    });
    expect(notice.textContent).toContain(
      `Không trả lời trong 15 giây. ${next}`,
    );
  });

  it('has no notice for a profile that is turned off', async () => {
    server.providers = [
      profile(1, { enabled: false, lastCall: lastCall('timeout') }),
    ];
    await open();

    expect(
      screen.queryByRole('region', { name: 'Nhà cung cấp đang lỗi' }),
    ).toBeNull();
  });
});

describe('S07, the figures of the month', () => {
  it('shows the three cards before the chain and the list', async () => {
    await open();
    const region = await figuresShown();

    expect(cardsOf(region)).toEqual([
      ['Lượt phân tích tháng 11', '312', '100 lượt tạo giao dịch thành công'],
      [
        'Đúng ngay, không cần sửa',
        '96%',
        '4 trong 100 lượt đã lưu phải sửa hoặc bỏ bớt khoản',
      ],
      ['Thời gian trung bình', '1,1 giây', 'Dự phòng được dùng 7 lần'],
    ]);
    expect(follows(region, chain())).toBe(true);
    expect(
      follows(
        chain(),
        screen.getByRole('list', { name: 'Nhà cung cấp đã thêm' }),
      ),
    ).toBe(true);
  });

  it('shows a month without parses', async () => {
    server.figures = someFigures({
      parses: 0,
      saved: 0,
      correctFirstTry: 0,
      averageLatencyMs: null,
      firstProviderFailed: 0,
    });
    await open();

    expect(cardsOf(await figuresShown()).map(([, value]) => value)).toEqual([
      '0',
      'Chưa có',
      'Chưa có',
    ]);
    expect(
      screen.getByText('Chưa có lượt nào được lưu trong tháng này'),
    ).toBeTruthy();
  });

  it('keeps the average of a month in which nothing was saved', async () => {
    server.figures = someFigures({
      parses: 9_999_999,
      saved: 0,
      correctFirstTry: 0,
      averageLatencyMs: 12,
    });
    await open();

    expect(cardsOf(await figuresShown()).map(([, value]) => value)).toEqual([
      '9.999.999',
      'Chưa có',
      'Dưới 0,1 giây',
    ]);
  });

  it('holds up neither the chain nor the list while they load', async () => {
    const user = userEvent.setup();
    const waiting = held(() => json(server.figures));
    server.next(FIGURES, waiting.answer);
    await open();

    expect(
      screen.getByRole('status', { name: 'Đang tải số liệu' }),
    ).toBeTruthy();
    await user.click(within(row('Claude')).getByRole('switch'));
    await waitFor(() =>
      expect(server.writes().map(({ call }) => call)).toEqual([
        `PUT /ai-providers/${server.providers[0]!.id}`,
      ]),
    );

    waiting.release();
    await figuresShown();
    expect(
      screen.queryByRole('status', { name: 'Đang tải số liệu' }),
    ).toBeNull();
  });

  it('says when they cannot be read, and reads only them again', async () => {
    const user = userEvent.setup();
    server.next(FIGURES, () => apiError('INTERNAL_ERROR', 500));
    server.next(FIGURES, () => apiError('INTERNAL_ERROR', 500));
    await open();

    const alert = await screen.findByRole('alert', {}, { timeout: 8000 });
    expect(alert.textContent).toContain('Không tải được số liệu của tháng.');
    expect(
      screen.queryByRole('region', { name: 'Số liệu trong tháng' }),
    ).toBeNull();
    expect(row('Claude')).toBeTruthy();
    const reads = server.reads();
    server.requests = [];

    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));

    await figuresShown();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(server.requests.map(({ call }) => call)).toEqual([FIGURES]);
    expect(reads).toBe(1);
  }, 15_000);
});

describe('S07 on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.startsWith('(max-width:'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  it('shows the compact chain and a row for each profile', async () => {
    server.providers = [
      profile(1, { name: 'Claude', lastCall: lastCall('success', 200, 1200) }),
      profile(2, { name: 'Gemini', lastCall: lastCall('http_error', 401) }),
    ];
    await open();

    expect(chainNames()).toEqual([
      '1ClaudeHoạt động · 1,2s',
      '2GeminiLỗi 401',
      '3Bộ quy tắcLuôn có',
    ]);
    expect(
      within(chain()).getAllByRole('listitem')[2]!.querySelector('svg'),
    ).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(
      within(
        screen.getByRole('list', { name: 'Nhà cung cấp đã thêm' }),
      ).getAllByRole('button'),
    ).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Quay lại' })).toBeTruthy();
    expect(document.body.textContent).toContain(CHAIN_NOTE);
  });

  it('puts one card of three figures first, then the notice and the chain', async () => {
    server.providers = [
      profile(1, { name: 'Claude', lastCall: lastCall('http_error', 401) }),
    ];
    await open();
    const region = await figuresShown();

    expect(
      within(region)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Tháng 11', 'Lượt phân tích', 'Đúng ngay', 'Trung bình']);
    expect(region.textContent).toContain('100 thành công');
    const notice = screen.getByRole('region', {
      name: 'Nhà cung cấp đang lỗi',
    });
    expect(follows(region, notice)).toBe(true);
    expect(follows(notice, chain())).toBe(true);
    expect(screen.getByRole('heading', { name: 'Đã thêm · 1/5' })).toBeTruthy();
  });

  it('goes to "Cài đặt" when there is nothing to go back to', async () => {
    const user = userEvent.setup();
    const router = await open();

    await user.click(screen.getByRole('button', { name: 'Quay lại' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/settings'),
    );
  });
});
