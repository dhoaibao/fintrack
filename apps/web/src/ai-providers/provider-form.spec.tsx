import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { createAppRouter } from '../routes.js';
import {
  BASE_URL_DROPPED,
  FIELD_ERRORS,
  FREE_TEXT_NOTE,
  FULL,
  GONE,
  KEY_AGAIN,
  KEY_NOTE,
  UNKNOWN_CREATE,
} from './copy.js';
import { timeoutChoices } from './draft.js';
import {
  apiError,
  createAiServer,
  held,
  id,
  json,
  lastCall,
  profile,
  sampleResult,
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

const KEY = 'sk-live-ABCDEF0123456789-wxyz';
const OFFLINE = 'Không kết nối được. Kiểm tra mạng rồi thử lại.';

let server: ReturnType<typeof createAiServer>;
// Each signed-in session makes its own client, which the tests have to find.
let clients: Set<QueryClient>;
let logged: string[];

const CLAUDE = () =>
  profile(1, {
    name: 'Claude',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-model',
    temperature: 0.7,
    keyLast4: '4f2a',
  });
const ROUTER = () => profile(2, { name: 'OpenRouter', timeoutMs: 1500 });

beforeEach(() => {
  server = createAiServer([CLAUDE(), ROUTER()]);
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  localStorage.clear();
  sessionStorage.clear();
  clients = new Set();
  const mount = QueryClient.prototype.mount;
  vi.spyOn(QueryClient.prototype, 'mount').mockImplementation(function (
    this: QueryClient,
  ) {
    clients.add(this);
    mount.call(this);
  });
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...parts: unknown[]) => {
      logged.push(parts.map(String).join(' '));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(search = '') {
  const user = userEvent.setup();
  const router = createAppRouter(
    createMemoryHistory({
      initialEntries: [`/settings/ai-providers${search}`],
    }),
  );
  render(<App router={router} />);
  // By label, as an open form hides the page behind it.
  await screen.findByLabelText('Thứ tự dự phòng');
  return { user, router };
}

const button = (name: string, within_: HTMLElement = document.body) =>
  within(within_).getByRole('button', { name }) as HTMLButtonElement;
const form = (name = 'Thêm nhà cung cấp') =>
  screen.getByRole('dialog', { name });
const queryForm = () =>
  screen.queryByRole('dialog', { name: /(Thêm|Sửa) nhà cung cấp/ });
/** The button that stands for the dropdown of the time limit. */
const timeoutTrigger = () =>
  within(queryForm()!).getByRole('button', { name: /^Chờ tối đa / });
async function pickTimeout(user: UserEvent, option: string) {
  await user.click(timeoutTrigger());
  await user.click(await screen.findByRole('option', { name: option }));
}
const field = (label: string) =>
  screen.getByLabelText(label, {
    selector: 'input, select',
  }) as HTMLInputElement;
const errorOf = (label: string) => {
  const input = field(label);
  const ids = input.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids
    .map((each) => document.getElementById(each))
    .filter((element) => element?.getAttribute('role') === 'alert')
    .map((element) => element!.textContent)
    .join('');
};
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const formAlert = async () =>
  within(queryForm()!).findByText(/./, { selector: '[role="alert"]' });
const banner = () => screen.findByRole('status', { name: 'Kết quả kiểm tra' });
const queryBanner = () =>
  screen.queryByRole('status', { name: 'Kết quả kiểm tra' });

async function openNew() {
  const opened = await open();
  await opened.user.click(button('Thêm nhà cung cấp'));
  return opened;
}

async function openEdit(name: string) {
  const opened = await open();
  await opened.user.click(button(`Sửa ${name}`));
  return opened;
}

function fillNew(key = KEY) {
  type('Tên hiển thị', 'DeepSeek');
  type('Base URL', 'https://api.deepseek.com/v1');
  type('API key', key);
  type('Model', 'deepseek-chat');
}

const save = (user: UserEvent) =>
  user.click(button('Lưu và thêm vào cuối chuỗi'));

/** Everywhere that the key could have stayed once the form is closed. */
function expectNoTraceOfKey(router: { state: { location: object } }) {
  const stringify = (value: unknown) =>
    JSON.stringify(value, (_name, each: unknown) =>
      typeof each === 'bigint' ? `${each}` : each,
    );
  expect(clients.size).toBeGreaterThan(0);
  for (const client of clients) {
    const queries = client
      .getQueryCache()
      .getAll()
      .map(({ queryKey, state }) => ({ queryKey, state }));
    expect(stringify(queries)).not.toContain(KEY);
    const mutations = client
      .getMutationCache()
      .getAll()
      .map(({ state }) => state);
    expect(stringify(mutations)).not.toContain(KEY);
  }
  expect(stringify({ ...localStorage })).not.toContain(KEY);
  expect(stringify({ ...sessionStorage })).not.toContain(KEY);
  expect(stringify(router.state.location)).not.toContain(KEY);
  expect(window.location.href).not.toContain(KEY);
  for (const [url] of vi.mocked(fetch).mock.calls) {
    expect(String(url)).not.toContain(KEY);
  }
  expect(document.body.innerHTML).not.toContain(KEY);
  for (const input of document.querySelectorAll('input')) {
    expect(input.value).not.toContain(KEY);
  }
  expect(logged.join('\n')).not.toContain(KEY);
}

describe('S07, adding a profile', () => {
  it('suggests the address of the protocol, and keeps one that was typed', async () => {
    const { user } = await openNew();

    expect(field('Base URL').value).toBe('https://api.openai.com/v1');
    expect(screen.getByText('Gồm cả phần phiên bản, ví dụ /v1.')).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Anthropic' }));
    expect(field('Base URL').value).toBe('https://api.anthropic.com');
    expect(screen.getByText('Chỉ tên miền, không thêm /v1.')).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(field('Base URL').value).toBe(
      'https://generativelanguage.googleapis.com',
    );
    type('Base URL', '');
    await user.click(screen.getByRole('radio', { name: 'OpenAI' }));
    expect(field('Base URL').value).toBe('https://api.openai.com/v1');
    type('Base URL', 'https://llm.example.com/v1');
    await user.click(screen.getByRole('radio', { name: 'Anthropic' }));
    expect(field('Base URL').value).toBe('https://llm.example.com/v1');
  });

  it('has no temperature for Anthropic', async () => {
    const { user } = await openNew();

    expect(screen.getByRole('slider', { name: 'Độ sáng tạo' })).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Anthropic' }));
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('says how the key is kept and that free text goes as written', async () => {
    await openNew();

    expect(form().textContent).toContain(KEY_NOTE);
    expect(form().textContent).toContain(FREE_TEXT_NOTE);
  });

  it('turns autofill off for the key, which shows only when asked', async () => {
    const { user } = await openNew();
    const key = field('API key');

    expect(key.type).toBe('password');
    expect(key.getAttribute('autocomplete')).toBe('new-password');
    for (const name of ['data-1p-ignore', 'data-lpignore', 'data-bwignore']) {
      expect(key.hasAttribute(name)).toBe(true);
    }
    expect(key.closest('form')).toBeNull();
    expect(key.hasAttribute('name')).toBe(false);
    await user.click(button('Hiện API key'));
    expect(key.type).toBe('text');
    await user.click(button('Ẩn API key'));
    expect(key.type).toBe('password');
  });

  it('adds it at the end of the chain and keeps no trace of the key', async () => {
    const { user, router } = await openNew();
    fillNew();

    await save(user);

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()).toEqual([
      {
        call: 'POST /ai-providers',
        body: {
          protocol: 'openai',
          name: 'DeepSeek',
          baseUrl: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          apiKey: KEY,
          temperature: 0.2,
          timeoutMs: 15_000,
          enabled: true,
        },
      },
    ]);
    const entries = within(
      screen.getByRole('list', { name: 'Thứ tự dự phòng' }),
    ).getAllByRole('listitem');
    expect(entries[2]!.textContent).toContain('DeepSeek');
    expect(document.body.textContent).toContain('•••• wxyz');
    expect(router.state.location.search).toEqual({});
    expectNoTraceOfKey(router);
  });

  it('drops the key when the form is cancelled', async () => {
    const { user, router } = await openNew();
    fillNew();

    await user.click(button('Hủy'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expectNoTraceOfKey(router);
    await user.click(button('Thêm nhà cung cấp'));
    expect(field('API key').value).toBe('');
    expect(server.writes()).toEqual([]);
  });

  it('keeps no trace of a key whose save failed', async () => {
    server.next('POST /ai-providers', () => apiError('INTERNAL_ERROR', 500));
    const { user, router } = await openNew();
    fillNew();

    await save(user);
    await formAlert();
    await user.click(button('Đóng'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expectNoTraceOfKey(router);
  });

  it.each<[string, string, string, keyof typeof FIELD_ERRORS]>([
    ['a blank name', 'Tên hiển thị', '  ', 'name'],
    ['a blank base URL', 'Base URL', ' ', 'baseUrl'],
    ['a model with a space', 'Model', 'a b', 'model'],
    ['a key of 11 characters', 'API key', 'sk-short-11', 'apiKey'],
    ['a key with a space', 'API key', 'sk-has a space-01234', 'apiKey'],
    ['no key', 'API key', '', 'apiKey'],
    ['a key beyond ASCII', 'API key', 'sk-khoá-0123456789', 'apiKey'],
  ])(
    'refuses %s without a request or an echo',
    async (_case, label, value, name) => {
      const { user } = await openNew();
      fillNew();
      type(label, value);

      await save(user);

      expect(errorOf(label)).toBe(FIELD_ERRORS[name]);
      expect(server.writes()).toEqual([]);
      if (value.trim().length > 3) {
        expect(document.body.textContent).not.toContain(value);
      }
      type(label, `${value}x`);
      expect(errorOf(label)).toBe('');
    },
  );

  it('shows a base URL that the API refused at its field, without its words', async () => {
    server.next('POST /ai-providers', () =>
      apiError('VALIDATION_FAILED', 400, 'baseUrl'),
    );
    const { user } = await openNew();
    fillNew();

    await save(user);

    await waitFor(() => expect(errorOf('Base URL')).toBe(FIELD_ERRORS.baseUrl));
    expect(document.body.textContent).not.toContain('refused');
    expect(field('API key').value).toBe(KEY);
  });

  it('sends one request for a double press', async () => {
    const answer = held(() => apiError('INTERNAL_ERROR', 500));
    server.next('POST /ai-providers', answer.answer);
    await openNew();
    fillNew();
    const submit = button('Lưu và thêm vào cuối chuỗi');

    // Both before the screen is drawn again.
    act(() => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(server.writes()).toHaveLength(1);
    expect(submit.disabled).toBe(true);
    await act(async () => answer.release());
    await waitFor(() => expect(submit.disabled).toBe(false));
  });

  it.each<[string, Answer, string]>([
    [
      'no connection',
      () => Promise.reject(new TypeError('offline')),
      `${OFFLINE} ${UNKNOWN_CREATE}`,
    ],
    [
      'no answer in time',
      () => Promise.reject(new DOMException('late', 'TimeoutError')),
      `${OFFLINE} ${UNKNOWN_CREATE}`,
    ],
    [
      'a server error',
      () => apiError('INTERNAL_ERROR', 500),
      `Hệ thống đang gặp sự cố. Vui lòng thử lại sau. ${UNKNOWN_CREATE}`,
    ],
    ['a full chain', () => apiError('CONFLICT', 409), FULL],
    [
      'a server without a master key',
      () => apiError('AI_KEYS_UNAVAILABLE', 409),
      'Chưa thể lưu hay dùng API key. Máy chủ chưa được cấu hình khóa mã hóa.',
    ],
    [
      'a refusal of the session',
      () => apiError('FORBIDDEN', 403),
      'Bạn không có quyền thực hiện thao tác này.',
    ],
  ])(
    'explains %s, stays open, and reads the list again',
    async (_case, answer, message) => {
      server.next('POST /ai-providers', answer);
      const { user } = await openNew();
      fillNew();

      await save(user);

      expect((await formAlert()).textContent).toBe(message);
      expect(server.reads()).toBe(2);
      expect(field('Tên hiển thị').value).toBe('DeepSeek');
      expect(button('Lưu và thêm vào cuối chuỗi').disabled).toBe(false);
    },
  );
});

describe('S07, changing a profile', () => {
  const path = () => `PUT /ai-providers/${CLAUDE().id}`;

  it('shows what is stored, and no key', async () => {
    await openEdit('Claude');

    expect(field('Tên hiển thị').value).toBe('Claude');
    expect(field('Model').value).toBe('claude-model');
    expect(field('API key').value).toBe('');
    expect(field('API key').placeholder).toBe(
      '•••• 4f2a · để trống để giữ key cũ',
    );
    expect(form('Sửa nhà cung cấp')).toBeTruthy();
  });

  it('keeps the stored key and temperature when they are left alone', async () => {
    const { user } = await openEdit('Claude');
    type('Tên hiển thị', 'Claude 2');

    await user.click(button('Lưu'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()).toEqual([
      {
        call: path(),
        body: {
          protocol: 'anthropic',
          name: 'Claude 2',
          baseUrl: 'https://api.anthropic.com',
          model: 'claude-model',
          temperature: 0.7,
          timeoutMs: 15_000,
          enabled: true,
        },
      },
    ]);
  });

  it('sends a new key when one is typed', async () => {
    const { user, router } = await openEdit('Claude');
    type('API key', KEY);

    await user.click(button('Lưu'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()[0]!.body).toMatchObject({ apiKey: KEY });
    expectNoTraceOfKey(router);
  });

  it.each<[string, (user: UserEvent) => Promise<void> | void]>([
    [
      'another base URL',
      () => void type('Base URL', 'https://proxy.example.com'),
    ],
    [
      'another protocol',
      (user) => user.click(screen.getByRole('radio', { name: 'Gemini' })),
    ],
  ])(
    'asks for the key again after %s, before any request',
    async (_case, move) => {
      const { user } = await openEdit('Claude');
      await move(user);
      expect(field('API key').placeholder).toBe('Nhập lại API key');

      await user.click(button('Lưu'));

      expect(errorOf('API key')).toBe(KEY_AGAIN);
      expect(server.writes()).toEqual([]);
      type('API key', KEY);
      await user.click(button('Lưu'));
      await waitFor(() => expect(server.writes()).toHaveLength(1));
    },
  );

  it('does not count a trailing slash as another base URL', async () => {
    const { user } = await openEdit('Claude');
    type('Base URL', 'https://api.anthropic.com/');

    await user.click(button('Lưu'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()[0]!.body).not.toHaveProperty('apiKey');
  });

  it('turns a profile off from the form', async () => {
    const { user } = await openEdit('Claude');
    await user.click(within(queryForm()!).getByRole('switch', { name: 'Bật' }));

    await user.click(button('Lưu'));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()[0]!.body).toMatchObject({ enabled: false });
  });

  it('offers a stored timeout that is not a usual one', async () => {
    const { user } = await openEdit('OpenRouter');

    expect(timeoutTrigger().textContent).toContain('1,5 giây');
    await user.click(timeoutTrigger());
    const options = (await screen.findAllByRole('option')).map(
      (option) => option.textContent,
    );
    expect(options).toEqual([
      '1,5 giây',
      '5 giây',
      '10 giây',
      '15 giây',
      '20 giây',
      '30 giây',
    ]);
  });

  it('lists each timeout once', () => {
    expect(timeoutChoices(15_000)).toEqual([
      5000, 10_000, 15_000, 20_000, 30_000,
    ]);
  });

  it('says that the server dropped a base URL that was not changed', async () => {
    server.next(path(), () => apiError('VALIDATION_FAILED', 400, 'baseUrl'));
    const { user } = await openEdit('Claude');

    await user.click(button('Lưu'));

    await waitFor(() => expect(errorOf('Base URL')).toBe(BASE_URL_DROPPED));
  });

  it('closes the form of a profile that is gone, and says so', async () => {
    const { user } = await openEdit('Claude');
    // Deleted in another tab.
    server.providers = [ROUTER()];

    await user.click(button('Lưu'));

    expect((await screen.findByRole('alert')).textContent).toBe(GONE);
    expect(queryForm()).toBeNull();
  });

  it('says so for an address that names no profile', async () => {
    const { router } = await open(`?provider=${id(999)}`);

    expect((await screen.findByRole('alert')).textContent).toBe(GONE);
    expect(queryForm()).toBeNull();
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it('starts each profile with nothing typed for another', async () => {
    await openEdit('Claude');
    type('API key', KEY);

    // The dialog covers the rows; the address can still move to another one.
    const openRow = async (name: string) => {
      fireEvent.click(
        screen.getByRole('button', { name: `Sửa ${name}`, hidden: true }),
      );
      await screen.findByDisplayValue(name);
    };
    await openRow('OpenRouter');

    expect(field('Tên hiển thị').value).toBe('OpenRouter');
    expect(field('API key').value).toBe('');
    await openRow('Claude');
    expect(field('API key').value).toBe('');
  });

  it('goes back to the list that opened it', async () => {
    const { user, router } = await openEdit('Claude');

    await user.click(button('Đóng'));
    await waitFor(() => expect(router.state.location.search).toEqual({}));

    expect(router.history.canGoBack()).toBe(false);
  });
});

/** S07 reached from another screen, so that going back too far shows. */
async function openFromBudget() {
  const user = userEvent.setup();
  const router = createAppRouter(
    createMemoryHistory({ initialEntries: ['/budget'] }),
  );
  render(<App router={router} />);
  await user.click(await screen.findByRole('button', { name: 'Tài khoản' }));
  await user.click(await screen.findByRole('button', { name: 'Cài đặt' }));
  // "Cài đặt" lists the settings; S07 is one of them (ADR-084).
  await user.click(
    await screen.findByRole('link', { name: /^Nhà cung cấp AI/ }),
  );
  await user.click(await screen.findByRole('button', { name: 'Sửa Claude' }));
  return { user, router };
}

describe('S07, leaving the form', () => {
  const settle = () =>
    act(() => new Promise<void>((done) => setTimeout(done, 50)));

  it('goes back once for two presses of close', async () => {
    const { router } = await openFromBudget();
    const close = button('Đóng');

    act(() => {
      fireEvent.click(close);
      fireEvent.click(close);
    });
    await settle();

    expect(router.state.location.pathname).toBe('/settings/ai-providers');
    expect(router.state.location.search).toEqual({});
  });

  it.each<[string, string]>([
    ['a save', 'Lưu'],
    ['a delete', 'Xóa nhà cung cấp'],
  ])(
    'stays on the screen that the user went to while %s was on its way',
    async (_case, action) => {
      const answer = held(() => json(CLAUDE()));
      const method = action === 'Lưu' ? 'PUT' : 'DELETE';
      const removing = action !== 'Lưu';
      server.next(`${method} /ai-providers/${CLAUDE().id}`, answer.answer);
      const { user, router } = await openFromBudget();
      if (removing) await user.click(button('Xóa nhà cung cấp'));
      await user.click(
        button(action, removing ? screen.getByRole('alertdialog') : undefined),
      );

      // The dialog covers the sidebar; the browser can still go elsewhere.
      await act(() => router.navigate({ to: '/' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      await act(async () => answer.release());
      await settle();

      expect(router.state.location.pathname).toBe('/');
    },
  );
});

describe('S07, deleting a profile', () => {
  const path = () => `DELETE /ai-providers/${CLAUDE().id}`;

  async function askToDelete() {
    const opened = await openEdit('Claude');
    await opened.user.click(button('Xóa nhà cung cấp'));
    const dialog = screen.getByRole('alertdialog');
    return { ...opened, dialog };
  }

  it('asks first, and does nothing when that is cancelled', async () => {
    const { user, dialog } = await askToDelete();

    expect(dialog.textContent).toContain('Xóa Claude?');
    expect(dialog.textContent).toContain('Key đã lưu cũng bị xóa.');
    expect(document.activeElement).toBe(button('Hủy', dialog));
    await user.click(button('Hủy', dialog));

    expect(server.writes()).toEqual([]);
    expect(queryForm()).toBeTruthy();
  });

  it('removes it after the confirmation, once', async () => {
    const { user, dialog } = await askToDelete();

    await user.click(button('Xóa nhà cung cấp', dialog));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(server.writes()).toEqual([{ call: path(), body: undefined }]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sửa Claude' })).toBeNull();
  });

  it('takes a profile that is already gone as deleted', async () => {
    const { user, dialog } = await askToDelete();
    server.providers = [ROUTER()];

    await user.click(button('Xóa nhà cung cấp', dialog));

    await waitFor(() => expect(queryForm()).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the form and says why when it fails', async () => {
    server.next(path(), () => Promise.reject(new TypeError('offline')));
    const { user, dialog } = await askToDelete();

    await user.click(button('Xóa nhà cung cấp', dialog));

    expect((await formAlert()).textContent).toBe(OFFLINE);
    expect(button('Xóa nhà cung cấp').disabled).toBe(false);
  });
});

describe('S07, the connection test', () => {
  const draft = 'POST /ai-providers/test';
  const testButton = () => button('Kiểm tra kết nối');
  const result = (changes: object) => () =>
    json({ ...lastCall('success', 200), result: sampleResult, ...changes });

  it('tests what is typed, also before the profile has a name', async () => {
    const { user } = await openNew();
    fillNew();
    type('Tên hiển thị', '');

    await user.click(testButton());

    const shown = await banner();
    expect(shown.textContent).toContain('Kết nối được · 640 ms');
    await waitFor(() =>
      expect(shown.textContent).toContain(
        'Thử với “cf 35k momo” → trả đúng mẫu JSON: Cà phê, 35.000 ₫, MoMo.',
      ),
    );
    expect(server.writes()).toEqual([
      {
        call: draft,
        body: expect.objectContaining({
          name: 'Chưa đặt tên',
          apiKey: KEY,
          model: 'deepseek-chat',
        }),
      },
    ]);
    expect(field('Tên hiển thị').value).toBe('');
  });

  it('sends nothing while a tested field is wrong', async () => {
    const { user } = await openNew();
    fillNew('sk-short');

    await user.click(testButton());

    expect(errorOf('API key')).toBe(FIELD_ERRORS.apiKey);
    expect(server.writes()).toEqual([]);
  });

  it.each([
    ['http_error', 401, 'Lỗi 401', 'API key không hợp lệ'],
    ['http_error', null, 'Lỗi', 'Nhà cung cấp từ chối yêu cầu.'],
    ['timeout', null, 'Quá thời gian', 'Không trả lời trong 15 giây.'],
    ['refused_address', null, 'Địa chỉ bị chặn', 'không được phép gọi.'],
    ['schema_mismatch', 200, 'Sai định dạng', 'không đúng mẫu JSON.'],
    ['network_error', null, 'Không kết nối được', 'Không kết nối được tới'],
    ['key_unreadable', null, 'Cần nhập lại key', 'không đọc được key'],
  ] as const)(
    'shows the outcome %s (%s)',
    async (outcome, status, title, text) => {
      server.next(draft, result({ outcome, httpStatus: status, result: null }));
      const { user } = await openNew();
      fillNew();

      await user.click(testButton());

      const shown = await banner();
      expect(shown.textContent).toContain(`${title} · 640 ms`);
      expect(shown.textContent).toContain(text);
      expect(shown.textContent).not.toContain('trả đúng mẫu');
    },
  );

  it('keeps a huge latency short', async () => {
    server.next(draft, result({ latencyMs: 9e15 }));
    const { user } = await openNew();
    fillNew();

    await user.click(testButton());

    expect((await banner()).textContent).toContain('· 999999 ms');
  });

  it('sends one request for a double press', async () => {
    const answer = held(result({}));
    server.next(draft, answer.answer);
    await openNew();
    fillNew();
    const submit = testButton();

    act(() => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(server.writes()).toHaveLength(1);
    expect(submit.getAttribute('aria-busy')).toBe('true');
    await act(async () => answer.release());
    expect(await banner()).toBeTruthy();
  });

  it('drops an answer to settings that have changed since', async () => {
    const answer = held(result({}));
    server.next(draft, answer.answer);
    const { user } = await openNew();
    fillNew();

    await user.click(testButton());
    type('Model', 'another-model');
    await act(async () => answer.release());

    expect(queryBanner()).toBeNull();
    expect(testButton().getAttribute('aria-busy')).toBeNull();
    await user.click(testButton());
    expect(await banner()).toBeTruthy();
    expect(server.writes()).toHaveLength(2);
  });

  it('keeps the result when only the name changes, and drops it for the key', async () => {
    const { user } = await openNew();
    fillNew();
    await user.click(testButton());
    await banner();

    type('Tên hiển thị', 'Tên khác');
    expect(queryBanner()).toBeTruthy();
    type('API key', `${KEY}1`);

    expect(queryBanner()).toBeNull();
  });

  it.each<[string, Answer, string]>([
    [
      'too many tests',
      () => apiError('RATE_LIMITED', 429),
      'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
    ],
    ['no connection', () => Promise.reject(new TypeError('x')), OFFLINE],
    [
      'no answer in time',
      () => Promise.reject(new DOMException('late', 'TimeoutError')),
      OFFLINE,
    ],
    [
      'an answer that is not a test result',
      () => json({ outcome: 'boom' }),
      'Đã xảy ra lỗi. Vui lòng thử lại.',
    ],
  ])('explains %s under the form', async (_case, answer, message) => {
    server.next(draft, answer);
    const { user } = await openNew();
    fillNew();

    await user.click(testButton());

    expect((await formAlert()).textContent).toBe(message);
    expect(testButton().disabled).toBe(false);
    expect(queryBanner()).toBeNull();
  });

  it('waits as long as the profile does, and ten seconds more', async () => {
    const asked = vi.spyOn(AbortSignal, 'timeout');
    const { user } = await openNew();
    fillNew();
    await pickTimeout(user, '30 giây');
    asked.mockClear();

    await user.click(testButton());
    await banner();

    expect(asked).toHaveBeenCalledWith(40_000);
  });

  it('tests the stored profile while the key is blank and nothing changed', async () => {
    const { user } = await openEdit('Claude');
    type('Tên hiển thị', 'Chỉ đổi tên');
    const reads = server.reads();

    await user.click(testButton());

    expect(await banner()).toBeTruthy();
    expect(server.writes()).toEqual([
      { call: `POST /ai-providers/${CLAUDE().id}/test`, body: undefined },
    ]);
    await waitFor(() => expect(server.reads()).toBe(reads + 1));
  });

  it('asks to save or to enter the key after a change', async () => {
    const { user } = await openEdit('Claude');
    type('Model', 'another-model');

    expect(testButton().disabled).toBe(true);
    expect(form('Sửa nhà cung cấp').textContent).toContain(
      'Lưu trước rồi kiểm tra, hoặc nhập lại API key.',
    );
    type('API key', KEY);
    expect(testButton().disabled).toBe(false);
    await user.click(testButton());

    expect(await banner()).toBeTruthy();
    expect(server.writes()).toEqual([
      {
        call: draft,
        body: expect.objectContaining({
          model: 'another-model',
          apiKey: KEY,
        }),
      },
    ]);
  });
});

describe('S07 on a phone, the form', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.startsWith('(max-width:'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  it('is a bottom sheet, opened by the plus button', async () => {
    const { user } = await openNew();

    expect(form()).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Thứ tự dự phòng' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'OpenAI' })).toBeTruthy();
    expect(button('Kiểm tra kết nối')).toBeTruthy();
    expect(button('Lưu')).toBeTruthy();
    expect(form().textContent).toContain(FREE_TEXT_NOTE);

    await user.click(button('Đóng'));
    expect(
      await screen.findByRole('list', { name: 'Thứ tự dự phòng' }),
    ).toBeTruthy();
  });

  it('opens a profile from its row, and deletes it', async () => {
    const { user } = await open();
    await user.click(
      screen.getByRole('button', { name: /Claude.*claude-model/ }),
    );

    await user.click(button('Xóa nhà cung cấp'));
    await user.click(
      button('Xóa nhà cung cấp', screen.getByRole('alertdialog')),
    );

    await screen.findByRole('list', { name: 'Thứ tự dự phòng' });
    expect(screen.queryByText('Claude')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
