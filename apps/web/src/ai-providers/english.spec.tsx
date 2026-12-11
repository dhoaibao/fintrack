import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../app.js';
import { keepLanguageInEffect } from '../lib/language-in-effect.js';
import { phoneMedia } from '../overview/test-data.js';
import { createAppRouter } from '../routes.js';
import { announcements } from './chain.js';
import {
  describeCompactFigures,
  describeFailure,
  describeFigures,
  describeNextInLine,
  describeSample,
  describeStatus,
  failureTitle,
  formatAverage,
  NOTES,
  PAGE,
} from './copy.js';
import { checkWithKey, initialValues } from './draft.js';
import { createAiServer, lastCall, profile, someFigures } from './test-api.js';

vi.mock('../lib/features.js', () => ({
  FEATURES: {
    themeChoice: true,
    walletManagement: true,
    languageChoice: true,
  },
}));

vi.mock('../lib/auth-client.js', () => ({
  authClient: {
    useSession: () => ({
      data: {
        user: {
          id: 'u1',
          name: 'Minh Anh',
          email: 'a@example.com',
          language: 'en',
        },
      },
      isPending: false,
      isRefetching: false,
      error: null,
    }),
    signUp: { email: vi.fn() },
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    sendVerificationEmail: vi.fn(),
    updateUser: vi.fn(),
  },
}));

const PROFILES = () => [
  profile(1, { name: 'Claude', lastCall: lastCall('http_error', 401) }),
  profile(2, { name: 'GPT', lastCall: lastCall('success', 200, 1200) }),
  profile(3, { name: 'Gemini', enabled: false }),
];

function open(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    value: width,
    writable: true,
    configurable: true,
  });
  if (width < 768) vi.stubGlobal('matchMedia', phoneMedia());
  const server = createAiServer(PROFILES());
  vi.stubGlobal('fetch', vi.fn(server.fetch));
  render(
    <App
      router={createAppRouter(
        createMemoryHistory({ initialEntries: ['/settings/ai-providers'] }),
      )}
      queryClient={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    />,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  keepLanguageInEffect('vi');
});

describe('the AI provider screen in English', () => {
  it('words the figures, the notice, the chain, and the list', async () => {
    open(1280);

    const list = await screen.findByRole('list', { name: 'Added providers' });
    expect(
      screen.getByRole('heading', { level: 1, name: 'AI providers' }),
    ).toBeTruthy();
    const figures = await screen.findByRole('region', {
      name: 'Figures of the month',
    });
    expect(figures.textContent).toContain('Reads in November');
    expect(figures.textContent).toContain('Right first time, no edits');
    expect(figures.textContent).toContain('1,1 seconds');
    expect(figures.textContent).toContain('Fallback used 7 times');

    const notice = screen.getByRole('region', { name: 'Failing provider' });
    expect(notice.textContent).toContain('Claude returned error 401');
    expect(notice.textContent).toContain(
      'When it fails, quick add moves on to GPT, then to the rules.',
    );
    expect(
      within(notice).getByRole('button', { name: 'Update key' }),
    ).toBeTruthy();

    const chain = screen.getByRole('list', { name: 'Fallback order' });
    expect(chain.textContent).toContain('Built-in rules');
    expect(chain.textContent).toContain('Off');
    expect(list.textContent).toContain('Working · 1,2 seconds');
    expect(
      within(list).getByRole('button', { name: 'Test Claude' }),
    ).toBeTruthy();
    expect(document.body.textContent).toContain(
      'The whole chain waits at most 45 seconds',
    );
  });

  it('words the form', async () => {
    open(1280);
    const user = userEvent.setup();

    await screen.findByRole('list', { name: 'Added providers' });
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    const form = await screen.findByRole('dialog', { name: 'Add provider' });
    expect(within(form).getByLabelText('Display name')).toBeTruthy();
    expect(within(form).getByLabelText('Base URL')).toBeTruthy();
    expect(form.textContent).toContain('Include the version part');
    expect(form.textContent).toContain('Wait at most');
    expect(form.textContent).toContain('15 seconds');
    await user.click(
      within(form).getByRole('button', {
        name: 'Save and add to the end of the chain',
      }),
    );
    expect(form.textContent).toContain('Enter a name of 1 to 60 characters.');
  });

  it('words the screen of a phone', async () => {
    open(390);

    await screen.findByRole('list', { name: 'Added providers' });
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Added · 3/5' })).toBeTruthy();
    expect(document.body.textContent).toContain('Hold and drag');
    const figures = await screen.findByRole('region', {
      name: 'Figures of the month',
    });
    expect(figures.textContent).toContain('November');
    expect(figures.textContent).toContain('4 reads edited');
    expect(figures.textContent).toContain('7 fallbacks');
  });
});

describe('the sample inputs of the screen', () => {
  it('quotes English inputs while there is no provider', async () => {
    const server = createAiServer([]);
    vi.stubGlobal('fetch', vi.fn(server.fetch));
    Object.defineProperty(window, 'innerWidth', {
      value: 1280,
      writable: true,
      configurable: true,
    });
    render(
      <App
        router={createAppRouter(
          createMemoryHistory({ initialEntries: ['/settings/ai-providers'] }),
        )}
        queryClient={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      />,
    );

    await screen.findByText('Type like a message');
    expect(document.body.textContent).toContain(
      'built-in rules (“35k”, “2.5m”, “150,000”)',
    );
    expect(document.body.textContent).toContain(
      '“coffee 35k momo” becomes the transaction Coffee · MoMo.',
    );
    expect(NOTES.en.rules).toBe(
      'The rules understand “35k”, “2.5m”, “150,000” without AI.',
    );
  });

  it('keeps the Vietnamese inputs', () => {
    expect(PAGE.vi.emptyWide).toContain('(“35k”, “2tr5”, “3 củ”)');
    expect(PAGE.vi.steps[2]!.text).toBe(
      '“cf 35k momo” sẽ thành giao dịch Cà phê · MoMo.',
    );
    expect(NOTES.vi.rules).toBe(
      'Bộ quy tắc hiểu “35k”, “2tr5”, “3 củ” mà không cần AI.',
    );
  });
});

describe('the helpers of the screen in English', () => {
  it('picks the singular for one', () => {
    const one = someFigures({
      saved: 1,
      correctFirstTry: 0,
      firstProviderFailed: 1,
      averageLatencyMs: 1000,
    });

    expect(describeFigures(one, 'en')[1]!.note).toBe(
      '1 of 1 saved read needed an edit or had items removed',
    );
    expect(describeFigures(one, 'en')[2]!.note).toBe('Fallback used 1 time');
    expect(describeCompactFigures(one, 'en').columns[2]!.note).toBe(
      '1 fallback',
    );
    expect(formatAverage(1000, 'en')).toBe('1 second');
    expect(formatAverage(4, 'en')).toBe('Under 0,1 seconds');
  });

  it('words a call, a failure, a sample, a drag, and a field', () => {
    expect(describeStatus(null, 'en').shortLabel).toBe('Untested');
    expect(describeStatus(lastCall('timeout'), 'en').label).toBe('Timed out');
    expect(describeFailure(lastCall('timeout'), 15_000, 'en')).toBe(
      'No answer within 15 seconds.',
    );
    const [claude, gpt] = PROFILES();
    expect(
      failureTitle({ ...claude!, lastCall: lastCall('network_error') }, 'en'),
    ).toBe('Claude: Could not connect');
    expect(describeNextInLine([claude!, gpt!], gpt!, 'en')).toBe(
      'When it fails, quick add uses the rules.',
    );
    expect(
      describeSample(
        {
          kind: 'expense',
          amount: 35_000n,
          merchant: 'cf',
          categoryId: null,
          walletId: null,
          occurredAt: '2026-11-29',
          split: null,
          confidence: 0.9,
          question: null,
        },
        [],
        [],
        () => '35.000',
        'en',
      ),
    ).toBe(
      'Tried “cf 35k momo” → returned the expected JSON: Unknown, 35.000 ₫, Unknown.',
    );
    const active = { id: claude!.id };
    expect(
      announcements([claude!, gpt!], 'en').onDragStart!({
        active,
      } as never),
    ).toBe('Picked up Claude, position 1 of 2.');
    const checked = checkWithKey(initialValues(null), 'en');
    expect(checked.ok ? null : checked.errors.model).toBe(
      'Enter a model name, with no accents and no spaces.',
    );
  });
});
