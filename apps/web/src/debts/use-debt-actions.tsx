/**
 * What the owner can do on S06, for both of its screens: the forms, and the
 * one-click change of the strategy.
 */
import type { Debt, DebtStrategy, DebtsView } from '@fintrack/shared';
import { Button, Skeleton, useToast } from '@fintrack/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { serverErrors } from '../goals/fields.js';
import { ApiRequestError } from '../lib/api.js';
import { useCategoriesQuery, useWalletsQuery } from '../lib/workspace.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { DEBTS_COPY } from './copy.js';
import { DebtForm } from './debt-form.js';
import { DebtOverlay } from './debt-overlay.js';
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
import { debtsQueryKey, planWrite, useDebtWrite } from './queries.js';

type Opening =
  | { type: 'form'; debtId: string | null }
  | { type: 'payment'; debtId: string }
  | { type: 'plan' };

export interface DebtActions {
  create: () => void;
  edit: (debt: Debt) => void;
  pay: (debt: Debt) => void;
  editExtra: () => void;
  choose: (strategy: DebtStrategy) => void;
  /** While a write is on its way. */
  busy: boolean;
}

/** What each form says about a field that the API refused. */
const FORM_FIELDS: Record<Opening['type'], Record<string, string>> = {
  form: FIELD_ERRORS,
  payment: {
    amount: PAYMENT_COPY.amountError,
    walletId: PAYMENT_COPY.walletError,
    categoryId: PAYMENT_COPY.categoryError,
  },
  plan: { extraAmount: PLAN_COPY.error },
};

function messageOf(cause: unknown): string {
  return cause instanceof ApiRequestError
    ? cause.userMessage
    : FORM_COPY.saveError;
}

export function useDebtActions({
  userId,
  workspaceId,
  view,
}: {
  userId: string | null;
  workspaceId: string | null;
  view: DebtsView | undefined;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const phone = useIsMobileViewport();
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
      action: { label: FORM_COPY.close, onClick: () => {} },
    });

  /**
   * What stops every write alike: the debt is gone, or the user may not write.
   * Answers whether it dealt with the cause.
   */
  function handled(cause: unknown): boolean {
    if (!(cause instanceof ApiRequestError)) return false;
    if (cause.code === 'NOT_FOUND') {
      void toList();
      notify(DEBTS_COPY.notFound);
      return true;
    }
    if (cause.code === 'FORBIDDEN') {
      notify(cause.userMessage);
      return true;
    }
    return false;
  }

  function refusalOf(cause: unknown, form: Opening['type']): Refusal {
    if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
      return { line: FORM_COPY.walletTaken };
    }
    const fields = serverErrors(cause, FORM_FIELDS[form]);
    return Object.keys(fields).length > 0
      ? { fields }
      : { line: messageOf(cause) };
  }

  const saveFrom =
    (id: number, form: Opening['type']): Save =>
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
      return refusalOf(outcome.cause, form);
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
      toast({ tone: 'compact', title: NOTICES.strategy(strategy) });
    } else if (!handled(outcome.cause)) {
      toast({
        tone: 'error',
        title: messageOf(outcome.cause),
        action: {
          label: FORM_COPY.retry,
          onClick: () => void choose(strategy),
        },
      });
    }
  }

  const actions: DebtActions = {
    create: () => show({ type: 'form', debtId: null }),
    edit: (debt) => show({ type: 'form', debtId: debt.id }),
    pay: (debt) => show({ type: 'payment', debtId: debt.id }),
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
      ? PLAN_COPY.title
      : what.type === 'payment'
        ? PAYMENT_COPY.title(debt!.name)
        : debt
          ? FORM_COPY.editTitle
          : FORM_COPY.createTitle;
  const description = !ready
    ? ''
    : what.type === 'plan'
      ? PLAN_COPY.description
      : what.type === 'payment'
        ? PAYMENT_COPY.description
        : FORM_COPY.description;

  function body() {
    if (!ready) return null;
    const shared = {
      workspaceId: workspaceId!,
      pending: writes.pending,
      save: saveFrom(opening.id, what.type),
      onClose: dismiss,
    };
    if (what.type === 'plan') {
      return (
        <PlanForm
          key={opening.id}
          {...shared}
          userId={userId!}
          plan={view.plan}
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
          onRemoved={leaveRemoved}
        />
      );
    }
    if (!wallets.data || !categories.data) {
      return wallets.isError || categories.isError ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-body-sm font-semibold">
            {FORM_COPY.choicesError}
          </p>
          <Button
            variant="secondary"
            className="h-11"
            onClick={() => {
              void wallets.refetch();
              void categories.refetch();
            }}
          >
            {FORM_COPY.retry}
          </Button>
        </div>
      ) : (
        <div role="status" aria-label={FORM_COPY.loadingChoices}>
          <Skeleton className="h-52 w-full rounded-md" />
        </div>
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

  const overlay = (
    <DebtOverlay
      open={open && ready}
      phone={phone}
      title={title}
      description={description}
      onClose={dismiss}
    >
      {body()}
    </DebtOverlay>
  );

  return { actions, overlay };
}
