/**
 * What the owner can do on S06, for both of its screens: the forms, and the
 * one-click change of the strategy.
 */
import type {
  Debt,
  DebtKind,
  DebtStrategy,
  DebtsView,
  Language,
} from '@fintrack/shared';
import { Button, Skeleton, useCopy, useLanguage, useToast } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { serverErrors } from '../goals/fields.js';
import { ApiRequestError } from '../lib/api.js';
import { languageInEffect } from '../lib/language-in-effect.js';
import { useCategoriesQuery, useWalletsQuery } from '../lib/workspace.js';
import { FormOverlay } from '../shell/form-overlay.js';
import { getTodayIsoDate } from '../lib/date.js';
import { DEBTS_COPY, PURCHASE_COPY, SCHEDULE_COPY } from './copy.js';
import { DebtForm } from './debt-form.js';
import {
  FIELD_ERRORS,
  FORM_COPY,
  NOTICES,
  PAYMENT_COPY,
  PLAN_COPY,
} from './form-copy.js';
import type { Refusal, Save } from './form-parts.js';
import { DEBTS_PATH } from './path.js';
import { PaymentForm } from './payment-dialog.js';
import { PlanForm } from './plan-dialog.js';
import { PurchaseForm } from './purchase-form.js';
import { debtsQueryKey, planWrite, useDebtWrite } from './queries.js';
import { ScheduleForm } from './schedule-form.js';

type Opening =
  | { type: 'form'; debtId: string | null; kind?: DebtKind }
  | { type: 'payment'; debtId: string }
  | { type: 'schedule'; debtId: string }
  | { type: 'purchase'; debtId: string }
  | { type: 'plan' };

export interface DebtActions {
  /** A new debt, of the kind that was pressed when one was. */
  create: (kind?: DebtKind) => void;
  edit: (debt: Debt) => void;
  pay: (debt: Debt) => void;
  editSchedule: (debt: Debt) => void;
  /** A Trả sau purchase in installments (ADR-077). */
  buy: (debt: Debt) => void;
  editExtra: () => void;
  choose: (strategy: DebtStrategy) => void;
  /** While a write is on its way. */
  busy: boolean;
}

/** What each form says about a field that the API refused. */
function formFields(
  language: Language,
): Record<Opening['type'], Record<string, string>> {
  const payment = PAYMENT_COPY[language];
  const purchase = PURCHASE_COPY[language];
  return {
    form: FIELD_ERRORS[language],
    payment: {
      amount: payment.amountError,
      walletId: payment.walletError,
      categoryId: payment.categoryError,
    },
    schedule: {},
    purchase: {
      title: purchase.itemError,
      categoryId: purchase.categoryError,
      feeCategoryId: purchase.categoryError,
      price: purchase.priceError,
      completedOn: purchase.completedLater,
      installments: purchase.overCap,
    },
    plan: { extraAmount: PLAN_COPY[language].error },
  };
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiRequestError
    ? cause.userMessage
    : FORM_COPY[languageInEffect()].saveError;
}

export function useDebtActions({
  userId,
  workspaceId,
  view,
  timezone,
}: {
  userId: string | null;
  workspaceId: string | null;
  view: DebtsView | undefined;
  timezone: string;
}) {
  const language = useLanguage();
  const copy = useCopy(DEBTS_COPY);
  const formCopy = useCopy(FORM_COPY);
  const notices = useCopy(NOTICES);
  const paymentCopy = useCopy(PAYMENT_COPY);
  const planCopy = useCopy(PLAN_COPY);
  const scheduleCopy = useCopy(SCHEDULE_COPY);
  const purchaseCopy = useCopy(PURCHASE_COPY);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const wallets = useWalletsQuery(workspaceId);
  const categories = useCategoriesQuery(workspaceId);
  const writes = useDebtWrite(userId ?? '', workspaceId ?? '');
  const [open, setOpen] = useState(false);
  // The key of each opening, so that nothing typed is kept for the next one.
  const [opening, setOpening] = useState<{ id: number; what: Opening | null }>({
    id: 0,
    what: null,
  });
  const latest = useRef(0);

  function show(what: Opening) {
    latest.current += 1;
    setOpening({ id: latest.current, what });
    setOpen(true);
  }

  /** A write that ends late closes its own opening, never a later one. */
  function closeOpening(id: number) {
    if (latest.current === id) setOpen(false);
  }

  /** Closing while a write is on its way would lose what it answers. */
  function dismiss() {
    if (!writes.isRunning()) setOpen(false);
  }

  const toList = () => navigate({ to: DEBTS_PATH });

  /**
   * Leaves for the list, and then takes the deleted debt out of what it holds,
   * so that it is not drawn while the re-read is on its way. The order matters:
   * without the debt, its own screen would say for a moment that it is missing.
   */
  const leaveRemoved = async (debtId: string) => {
    await toList();
    if (!userId || !workspaceId) return;
    queryClient.setQueryData<DebtsView>(
      debtsQueryKey(userId, workspaceId),
      (cached) =>
        cached && {
          ...cached,
          debts: cached.debts.filter((each) => each.id !== debtId),
        },
    );
  };

  const notify = (title: string) =>
    toast({
      tone: 'error',
      title,
      action: { label: formCopy.close, onClick: () => {} },
    });

  /**
   * What stops every write alike: the debt is gone, or the user may not write.
   * Answers whether it dealt with the cause.
   */
  function handled(cause: unknown): boolean {
    if (!(cause instanceof ApiRequestError)) return false;
    if (cause.code === 'NOT_FOUND') {
      void toList();
      notify(copy.notFound);
      return true;
    }
    if (cause.code === 'FORBIDDEN') {
      notify(cause.userMessage);
      return true;
    }
    return false;
  }

  function refusalOf(
    cause: unknown,
    form: Opening['type'],
    kind: DebtKind | undefined,
  ): Refusal {
    if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
      // A stale schedule, and a write into an archived card or Trả sau wallet,
      // are each refused on a path of their own.
      const path = cause.details[0]?.path[0];
      if (path === 'schedule') return { line: formCopy.scheduleChanged };
      return {
        line:
          path !== 'card'
            ? formCopy.walletTaken
            : kind === 'pay_later'
              ? formCopy.payLaterArchived
              : formCopy.cardArchived,
      };
    }
    const fields = serverErrors(cause, formFields(language)[form]);
    return Object.keys(fields).length > 0
      ? { fields }
      : { line: messageOf(cause) };
  }

  const saveFrom =
    (id: number, form: Opening['type'], kind?: DebtKind): Save =>
    async (work, notice) => {
      const outcome = await writes.run(work);
      if (!outcome) return null;
      if (outcome.ok) {
        closeOpening(id);
        toast({ tone: 'compact', title: notice });
        return null;
      }
      if (handled(outcome.cause)) {
        closeOpening(id);
        return null;
      }
      return refusalOf(outcome.cause, form, kind);
    };

  /**
   * Also the retry of its own failure, pressed at any later time, so it takes
   * nothing from this render's view.
   */
  async function choose(strategy: DebtStrategy) {
    if (!userId || !workspaceId) return;
    const outcome = await writes.run(
      planWrite(queryClient, userId, workspaceId, { strategy }),
    );
    if (!outcome) return;
    if (outcome.ok) {
      toast({ tone: 'compact', title: notices.strategy(strategy) });
    } else if (!handled(outcome.cause)) {
      toast({
        tone: 'error',
        title: messageOf(outcome.cause),
        action: {
          label: formCopy.retry,
          onClick: () => void choose(strategy),
        },
      });
    }
  }

  const actions: DebtActions = {
    create: (kind) => show({ type: 'form', debtId: null, kind }),
    edit: (debt) => show({ type: 'form', debtId: debt.id }),
    pay: (debt) => show({ type: 'payment', debtId: debt.id }),
    editSchedule: (debt) => show({ type: 'schedule', debtId: debt.id }),
    buy: (debt) => show({ type: 'purchase', debtId: debt.id }),
    editExtra: () => show({ type: 'plan' }),
    choose: (strategy) => {
      // The chosen one has nothing to change.
      if (view?.plan.strategy !== strategy) void choose(strategy);
    },
    busy: writes.pending,
  };

  const what = opening.what;
  const debtId = what && what.type !== 'plan' ? what.debtId : null;
  const debt = view?.debts.find((each) => each.id === debtId) ?? null;
  // A debt that is gone, as after its delete, has no form to show.
  const ready =
    what !== null &&
    view !== undefined &&
    userId !== null &&
    workspaceId !== null &&
    (debtId === null || debt !== null);

  const title = !ready
    ? ''
    : what.type === 'plan'
      ? planCopy.title
      : what.type === 'payment'
        ? paymentCopy.title(debt!.name)
        : what.type === 'schedule'
          ? scheduleCopy.editTitle(debt!.name)
          : what.type === 'purchase'
            ? purchaseCopy.title(debt!.name)
            : debt
              ? formCopy.editTitle
              : formCopy.createTitle;
  const description = !ready
    ? ''
    : what.type === 'plan'
      ? planCopy.description
      : what.type === 'payment'
        ? paymentCopy.description
        : what.type === 'schedule'
          ? scheduleCopy.description
          : what.type === 'purchase'
            ? purchaseCopy.description
            : formCopy.description;

  function body() {
    if (!ready) return null;
    const shared = {
      workspaceId: workspaceId!,
      pending: writes.pending,
      save: saveFrom(opening.id, what.type, debt?.kind),
      onClose: dismiss,
    };
    if (what.type === 'plan') {
      return (
        <PlanForm
          key={opening.id}
          {...shared}
          userId={userId!}
          timezone={timezone}
          view={view}
        />
      );
    }
    if (what.type === 'form') {
      return (
        <DebtForm
          key={opening.id}
          {...shared}
          debts={view.debts}
          wallets={wallets.data}
          walletsFailed={wallets.isError}
          onRetryWallets={() => void wallets.refetch()}
          debt={debt}
          initialKind={what.kind}
          onRemoved={leaveRemoved}
          onCreatedPayLater={(created) =>
            show({ type: 'schedule', debtId: created })
          }
        />
      );
    }
    if (what.type === 'schedule') {
      return (
        <ScheduleForm
          key={opening.id}
          {...shared}
          debt={debt!}
          today={getTodayIsoDate(timezone)}
        />
      );
    }
    if (!wallets.data || !categories.data) {
      return wallets.isError || categories.isError ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <p role="alert" className="text-small text-text-2">
            {formCopy.choicesError}
          </p>
          <Button
            variant="secondary"
            className="max-md:h-11"
            onClick={() => {
              void wallets.refetch();
              void categories.refetch();
            }}
          >
            {formCopy.retry}
          </Button>
        </div>
      ) : (
        <div
          role="status"
          aria-label={formCopy.loadingChoices}
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-32 w-full rounded-notice" />
          <Skeleton className="h-10 w-full rounded-control" />
        </div>
      );
    }
    if (what.type === 'purchase') {
      return (
        <PurchaseForm
          key={opening.id}
          {...shared}
          debt={debt!}
          categories={categories.data}
          today={getTodayIsoDate(timezone)}
        />
      );
    }
    return (
      <PaymentForm
        key={opening.id}
        {...shared}
        debt={debt!}
        wallets={wallets.data}
        categories={categories.data}
      />
    );
  }

  // Under the title of a dialog; a sheet has no such line.
  const line = !ready
    ? null
    : what.type === 'plan'
      ? planCopy.line
      : what.type === 'form' && !debt
        ? formCopy.line
        : null;

  const overlay = (
    <FormOverlay
      open={open && ready}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
      title={title}
      hint={line}
      description={description}
    >
      {body()}
    </FormOverlay>
  );

  return { actions, overlay };
}
