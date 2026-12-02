/** One goal or the fund, as S05-GoalDetail draws it (ADR-036, ADR-052). */
import type { Goal, GoalsView } from '@fintrack/shared';
import { AmountText, Button, Card, RedesignScope, cn } from '@fintrack/ui';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { getTodayIsoDate, toFormDateTimeParts } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { SearchField } from '../shell/search-field.js';
import {
  behindText,
  GOALS_COPY,
  GOALS_PAGE,
  goalTransfer,
  money,
  monthText,
  STATUS_LABELS,
  tenthsText,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import {
  BADGE,
  BehindNote,
  TransfersCard,
  WalletsFailed,
  type TransferRow,
} from './goal-parts.js';
import { GOALS_PATH } from './path.js';
import { DetailLoading, LoadError } from './states.js';
import { useGoalActions, type GoalActions } from './use-goal-actions.js';
import { useGoalsScreen } from './use-goals-screen.js';
import { GoalRing, lookOf } from './visuals.js';

type Screen = ReturnType<typeof useGoalsScreen>;

export function GoalDetailPage() {
  const screen = useGoalsScreen();
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY);
  const { goalId } = useParams({ strict: false }) as { goalId?: string };
  const { view } = screen;
  const goal = view
    ? [view.emergency, ...view.goals].find((each) => each?.id === goalId)
    : undefined;
  const toList = () => void navigate({ to: GOALS_PATH });
  const { actions, sheet } = useGoalActions({
    ...screen,
    // A deleted goal has no screen of its own left.
    onRemoved: toList,
  });
  const owner = screen.isOwner && goal ? actions : undefined;
  // Off until the goal is read; gone for a member and for no goal.
  const writing =
    (screen.role !== undefined && !screen.isOwner) || (view && !goal)
      ? null
      : { goal: goal ?? undefined, actions: owner };

  return (
    <RedesignScope>
      <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-4 md:gap-6">
        <Header
          phone={phone}
          goal={goal ?? undefined}
          writing={writing}
          onBack={toList}
        />
        {!view ? (
          screen.failed ? (
            <LoadError onRetry={screen.retry} />
          ) : (
            <DetailLoading />
          )
        ) : goal ? (
          <Detail
            goal={goal}
            view={view}
            screen={screen}
            phone={phone}
            actions={owner}
          />
        ) : (
          <Card
            padding="none"
            className="flex flex-col items-center gap-3 px-4 py-10 text-center"
          >
            <p className="text-body font-semibold text-text">
              {GOALS_COPY.notFound}
            </p>
            <Button
              variant="secondary"
              onClick={toList}
              className="max-md:h-11"
            >
              {GOALS_COPY.backToList}
            </Button>
          </Card>
        )}
        {sheet}
      </section>
    </RedesignScope>
  );
}

function Header({
  phone,
  goal,
  writing,
  onBack,
}: {
  phone: boolean;
  goal: Goal | undefined;
  writing: { goal?: Goal; actions?: GoalActions } | null;
  onBack: () => void;
}) {
  const title = goal?.name ?? GOALS_COPY.phoneTitle;
  const ready = Boolean(writing?.actions && writing.goal);
  const act = (run: (actions: GoalActions, goal: Goal) => void) => () => {
    if (writing?.actions && writing.goal) run(writing.actions, writing.goal);
  };

  if (phone) {
    return (
      <header className="flex items-center gap-3">
        <Button
          variant="secondary"
          size="icon-lg"
          aria-label={GOALS_COPY.back}
          onClick={onBack}
          className="[&_svg]:size-[17px]"
        >
          <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-center text-[17px] leading-6 font-bold text-text">
          {title}
        </h1>
        {writing ? (
          <Button
            variant="secondary"
            size="icon-lg"
            aria-label={ACTION_COPY.edit}
            disabled={!ready}
            onClick={act((actions, each) => actions.edit(each))}
            className="[&_svg]:size-[17px]"
          >
            <Pencil aria-hidden="true" strokeWidth={2} />
          </Button>
        ) : (
          // Keeps the title in the middle.
          <span className="size-11 flex-none" />
        )}
      </header>
    );
  }

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-1.5 text-small leading-[19px] text-text-muted">
          <Link
            to={GOALS_PATH}
            className="flex-none rounded-badge outline-hidden hover:text-text focus-visible:shadow-halo-button"
          >
            {GOALS_COPY.title}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5 flex-none" />
          <span className="truncate font-semibold text-text-2">{title}</span>
        </div>
        <h1 className="truncate text-h1 text-text">{title}</h1>
        <p className="min-h-5 text-body text-text-muted">
          {goal
            ? goal.kind === 'emergency'
              ? GOALS_PAGE.fund
              : GOALS_PAGE.sinking
            : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchField />
        {writing ? (
          <>
            <Button
              variant="secondary"
              aria-label={ACTION_COPY.edit}
              disabled={!ready}
              onClick={act((actions, each) => actions.edit(each))}
            >
              <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
              {GOALS_PAGE.edit}
            </Button>
            <Button
              variant="secondary"
              disabled={!ready}
              onClick={act((actions, each) => actions.move(each, 'out'))}
            >
              {ACTION_COPY.take}
            </Button>
            <Button
              disabled={!ready}
              onClick={act((actions, each) => actions.move(each, 'in'))}
            >
              <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
              {ACTION_COPY.add}
            </Button>
          </>
        ) : null}
      </div>
    </header>
  );
}

/** What the badge under the figure says: how the goal or the fund stands. */
function standing(goal: Goal): { text: string; warns: boolean } | null {
  if (goal.status === null) {
    return goal.runwayTenths === null
      ? null
      : {
          text: `Đủ sống ${tenthsText(goal.runwayTenths)} tháng`,
          warns: false,
        };
  }
  if (goal.status !== 'behind') {
    return { text: STATUS_LABELS[goal.status], warns: false };
  }
  return {
    text: `${STATUS_LABELS.behind} ${money(goal.target! - goal.saved)}`,
    warns: true,
  };
}

function targetLine(goal: Goal): string {
  if (goal.target === null) return GOALS_COPY.noBasis;
  return goal.deadline === null
    ? `trên ${money(goal.target)} · ${goal.months} tháng chi tiêu`
    : `trên ${money(goal.target)} · hạn ${monthText(goal.deadline)}`;
}

function Detail({
  goal,
  view,
  screen,
  phone,
  actions,
}: {
  goal: Goal;
  view: GoalsView;
  screen: Screen;
  phone: boolean;
  actions?: GoalActions;
}) {
  const { walletName, walletsFailed, retryWallets, timezone } = screen;
  const state = standing(goal);
  const { auto } = goal;
  const named = (id: string) => walletName(id) ?? '…';
  const rows: [string, string][] = [
    [
      GOALS_COPY.detailAuto,
      auto?.enabled
        ? `${money(auto.amount)} · ngày ${auto.day}`
        : GOALS_COPY.off,
    ],
    [
      GOALS_COPY.detailFrom,
      auto?.enabled ? named(auto.walletId) : GOALS_COPY.off,
    ],
    [GOALS_PAGE.heldAt, named(goal.walletId)],
  ];
  if (goal.neededPerMonth !== null) {
    rows.push([GOALS_COPY.detailNeeded, `${money(goal.neededPerMonth)}/tháng`]);
  } else if (view.basis.average !== null) {
    rows.push([GOALS_COPY.detailAverage, `${money(view.basis.average)}/tháng`]);
  }
  const transfers: TransferRow[] = view.recent
    .filter((transfer) => transfer.goalId === goal.id)
    .map((transfer) => ({
      id: transfer.transactionId,
      out: transfer.kind === 'withdraw',
      amount: transfer.amount,
      ...goalTransfer(
        transfer,
        walletName(transfer.otherWalletId),
        toFormDateTimeParts(transfer.occurredAt, timezone).date,
      ),
    }));
  // The boards of a phone leave the callout out; its badge says the amount.
  const behind = !phone && goal.status === 'behind';

  return (
    <>
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-3 md:gap-4',
          (behind || transfers.length > 0) &&
            'lg:grid-cols-[380px_minmax(0,1fr)]',
        )}
      >
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          <Card className="flex flex-col items-center gap-2.5 text-center">
            <GoalRing
              percent={goal.percent}
              look={lookOf(goal)}
              size="detail"
            />
            <span className="max-w-full text-body font-semibold break-words text-text-muted">
              {goal.name}
            </span>
            <AmountText
              amount={goal.saved}
              size={30}
              className="max-w-full truncate leading-11"
            />
            <p className="text-small leading-[19px] text-text-muted">
              {targetLine(goal)}
            </p>
            {state ? (
              <span
                className={cn(
                  BADGE,
                  state.warns
                    ? 'bg-warning-soft text-warning'
                    : 'bg-success-soft text-success',
                )}
              >
                {state.text}
              </span>
            ) : null}
          </Card>
          <Card padding="none" className="px-5 py-1">
            <dl>
              {rows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex min-h-12 items-center justify-between gap-3 border-t border-border first:border-t-0"
                >
                  <dt className="text-small leading-[19px] text-text-muted">
                    {label}
                  </dt>
                  <dd className="min-w-0 truncate text-body font-semibold text-text">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {walletsFailed ? <WalletsFailed onRetry={retryWallets} /> : null}
          </Card>
        </div>
        {behind || transfers.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-3 md:gap-4">
            {behind ? (
              <BehindNote
                title={GOALS_PAGE.behindTitle}
                text={behindText(goal, getTodayIsoDate(timezone))}
              />
            ) : null}
            {transfers.length > 0 ? (
              <TransfersCard
                rows={transfers}
                walletsFailed={false}
                onRetryWallets={retryWallets}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {phone && actions ? (
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => actions.move(goal, 'out')}
            className="flex-1"
          >
            {ACTION_COPY.take}
          </Button>
          <Button
            size="lg"
            onClick={() => actions.move(goal, 'in')}
            className="flex-1"
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
            {ACTION_COPY.add}
          </Button>
        </div>
      ) : null}
    </>
  );
}
