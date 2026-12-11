/**
 * "Bắt đầu với FinTrack": the steps a workspace still lacks, each read from
 * data the workspace already has. Nothing is stored and nothing dismisses it;
 * it goes once the three required steps are done (ADR-083).
 */
import type { AiProvider, BudgetView, Wallet } from '@fintrack/shared';
import { cn, useCopy } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  PieChart,
  Sparkles,
  Wallet as WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { useId } from 'react';
import { AI_PROVIDERS_PATH } from '../ai-providers/path.js';
import { useTransactionModal } from '../transactions/add-transaction-context.js';
import { WALLETS_PATH } from '../wallets/path.js';
import { BlockCard } from './block-parts.js';
import { GETTING_STARTED_COPY } from './copy.js';

export interface GettingStartedInput {
  /** The wallets that are not archived. */
  wallets: readonly Wallet[] | undefined;
  transaction: boolean | undefined;
  budget: BudgetView | undefined;
  providers: readonly AiProvider[] | undefined;
}

export interface GettingStartedSteps {
  wallet: boolean;
  transaction: boolean;
  budget: boolean;
  ai: boolean;
}

/**
 * The steps when the card shows, else null: until every read has landed, so
 * it never guesses a step, and once the three required steps are done. The
 * page renders nothing at all for null, wrapper included.
 */
export function gettingStartedSteps(
  input: GettingStartedInput,
): GettingStartedSteps | null {
  const { wallets, transaction, budget, providers } = input;
  if (
    wallets === undefined ||
    transaction === undefined ||
    budget === undefined ||
    providers === undefined
  ) {
    return null;
  }
  const steps = {
    wallet: wallets.length > 0,
    transaction,
    budget: budget.plan !== null,
    ai: providers.some((provider) => provider.enabled),
  };
  return steps.wallet && steps.transaction && steps.budget ? null : steps;
}

const FOCUS = 'outline-hidden focus-visible:shadow-halo-button';
const ROW =
  'flex min-h-14 min-w-0 items-center gap-3 rounded-control border border-border px-3 py-2.5 text-left';

interface Face {
  /** Prefixes the ids that name and describe the step's control. */
  id: string;
  icon: LucideIcon;
  title: string;
  line: string;
  done: boolean;
  optional?: boolean;
}

/** An open step's control is named by its title; the rest describes it. */
function labelsOf({ id, optional }: Face) {
  return {
    'aria-labelledby': `${id}-title`,
    'aria-describedby': optional ? `${id}-line ${id}-badge` : `${id}-line`,
  };
}

function StepFace({ id, icon: Icon, title, line, done, optional }: Face) {
  const copy = useCopy(GETTING_STARTED_COPY);
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 flex-none items-center justify-center rounded-icon',
          done
            ? 'bg-success-soft text-success'
            : 'bg-primary-soft text-primary',
        )}
      >
        {done ? (
          <Check className="size-4.5" strokeWidth={2.4} />
        ) : (
          <Icon className="size-4.5" strokeWidth={2} />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span
            id={`${id}-title`}
            className="text-body font-semibold text-text"
          >
            {title}
          </span>
          {optional ? (
            <span
              id={`${id}-badge`}
              className="inline-flex items-center rounded-badge bg-surface-2 px-2 py-0.5 text-caption font-semibold text-text-2"
            >
              {copy.optional}
            </span>
          ) : null}
        </span>
        <span
          id={`${id}-line`}
          className="text-caption font-medium text-text-muted"
        >
          {line}
        </span>
      </span>
      {done ? (
        <span className="flex-none text-caption font-semibold text-success">
          {copy.done}
        </span>
      ) : (
        <ChevronRight
          aria-hidden="true"
          className="size-4 flex-none text-text-muted"
          strokeWidth={2}
        />
      )}
    </>
  );
}

export function GettingStartedCard({ steps }: { steps: GettingStartedSteps }) {
  const { openAddTransaction } = useTransactionModal();
  const id = useId();
  const copy = useCopy(GETTING_STARTED_COPY);
  const doneCount = [steps.wallet, steps.transaction, steps.budget].filter(
    Boolean,
  ).length;

  const link = (to: string, face: Face, search?: Record<string, never>) =>
    face.done ? (
      <li className={ROW}>
        <StepFace {...face} />
      </li>
    ) : (
      <li className="flex min-w-0">
        <Link
          to={to}
          search={search}
          {...labelsOf(face)}
          className={cn(ROW, 'flex-1 hover:bg-surface-2', FOCUS)}
        >
          <StepFace {...face} />
        </Link>
      </li>
    );

  const transactionFace = {
    id: `${id}-transaction`,
    icon: ArrowLeftRight,
    title: copy.transaction,
    line: copy.transactionLine,
    done: steps.transaction,
  };

  return (
    <BlockCard title={copy.title} subtitle={copy.progress(doneCount)}>
      <ul className="mt-3 grid gap-2.5 lg:grid-cols-2">
        {link(WALLETS_PATH, {
          id: `${id}-wallet`,
          icon: WalletIcon,
          title: copy.wallet,
          line: copy.walletLine,
          done: steps.wallet,
        })}
        {transactionFace.done ? (
          <li className={ROW}>
            <StepFace {...transactionFace} />
          </li>
        ) : (
          <li className="flex min-w-0">
            <button
              type="button"
              onClick={() => openAddTransaction()}
              {...labelsOf(transactionFace)}
              className={cn(
                ROW,
                'flex-1 cursor-pointer hover:bg-surface-2',
                FOCUS,
              )}
            >
              <StepFace {...transactionFace} />
            </button>
          </li>
        )}
        {link('/budget', {
          id: `${id}-budget`,
          icon: PieChart,
          title: copy.budget,
          line: copy.budgetLine,
          done: steps.budget,
        })}
        {link(
          AI_PROVIDERS_PATH,
          {
            id: `${id}-ai`,
            icon: Sparkles,
            title: copy.ai,
            line: copy.aiLine,
            done: steps.ai,
            optional: true,
          },
          {},
        )}
      </ul>
    </BlockCard>
  );
}
