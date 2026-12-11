/** Screen S05, the list, as its boards draw it (ADR-052). */
import type { GoalsView } from '@fintrack/shared';
import {
  Button,
  Card,
  EmptyState,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { PiggyBank, Plus } from 'lucide-react';
import { getTodayIsoDate } from '../lib/date.js';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import {
  GOALS_COPY,
  GOALS_PAGE,
  offerText,
  subtitle,
  suggestionOf,
} from './copy.js';
import { ACTION_COPY } from './form-copy.js';
import {
  FundCard,
  FundOffer,
  GoalCard,
  GoalRow,
  listTransfers,
  SuggestionBlock,
  SummaryCards,
  TransfersCard,
} from './goal-parts.js';
import { GoalsHeader } from './goals-header.js';
import { PlanSwitch } from './section-switch.js';
import { ListLoading, LoadError } from './states.js';
import { useGoalActions, type GoalActions } from './use-goal-actions.js';
import { useGoalsScreen } from './use-goals-screen.js';

type Screen = ReturnType<typeof useGoalsScreen>;

function isEmpty(view: GoalsView) {
  return !view.emergency && view.goals.length === 0;
}

export function GoalsPage() {
  const page = useCopy(GOALS_PAGE);
  const language = useLanguage();
  const screen = useGoalsScreen();
  const phone = useMediaQuery(PHONE_QUERY);
  const { view } = screen;
  const { actions, sheet } = useGoalActions(screen);
  // A member reads only; the API refuses a member's write too.
  const owner = screen.isOwner && view ? actions : undefined;
  const member = screen.role !== undefined && !screen.isOwner;

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-5 md:gap-6">
      <GoalsHeader
        phone={phone}
        line={
          !view
            ? ''
            : isEmpty(view)
              ? page.emptyLine
              : subtitle(view.goals, language)
        }
        create={
          member ? null : { onCreate: owner && (() => owner.create('sinking')) }
        }
      />
      <PlanSwitch current="goals" />
      {!view ? (
        screen.failed ? (
          <LoadError onRetry={screen.retry} />
        ) : (
          <ListLoading />
        )
      ) : isEmpty(view) ? (
        <Empty view={view} phone={phone} actions={owner} />
      ) : (
        <List view={view} phone={phone} actions={owner} screen={screen} />
      )}
      {sheet}
    </section>
  );
}

/** Nothing yet: the fund is the first thing offered. */
function Empty({
  view,
  phone,
  actions,
}: {
  view: GoalsView;
  phone: boolean;
  actions?: GoalActions;
}) {
  const copy = useCopy(GOALS_COPY);
  const page = useCopy(GOALS_PAGE);
  const actionCopy = useCopy(ACTION_COPY);
  const language = useLanguage();
  if (!actions) {
    return (
      <EmptyState
        icon={PiggyBank}
        title={copy.emptyTitle}
        description={copy.emptyMember}
      />
    );
  }
  const createFund = () => actions.create('emergency');
  if (!phone) {
    return (
      <FundOffer
        average={view.basis.average}
        phone={false}
        onCreate={createFund}
      />
    );
  }
  return (
    <>
      <EmptyState
        icon={PiggyBank}
        title={copy.emptyTitle}
        description={offerText(view.basis.average, true, language)}
        action={{ label: actionCopy.createFund, onClick: createFund }}
      />
      <Button
        variant="secondary"
        size="lg"
        onClick={() => actions.create('sinking')}
        className="w-full"
      >
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
        {page.createOther}
      </Button>
    </>
  );
}

function List({
  view,
  phone,
  actions,
  screen,
}: {
  view: GoalsView;
  phone: boolean;
  actions?: GoalActions;
  screen: Screen;
}) {
  const copy = useCopy(GOALS_COPY);
  const language = useLanguage();
  // A phone has no board for it, and had none before.
  const suggestion = phone
    ? null
    : suggestionOf(view.goals, getTodayIsoDate(screen.timezone), language);
  const fund = view.emergency ? (
    <FundCard
      fund={view.emergency}
      average={view.basis.average}
      phone={phone}
      actions={actions}
    />
  ) : (
    <FundOffer
      average={view.basis.average}
      phone={phone}
      onCreate={actions && (() => actions.create('emergency'))}
    />
  );

  return (
    <>
      {phone ? (
        fund
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          {fund}
          <SummaryCards view={view} />
        </div>
      )}

      {view.goals.length === 0 ? (
        <Card className="max-md:p-4">
          <p className="text-small text-text-muted">{copy.noGoals}</p>
        </Card>
      ) : phone ? (
        <Card padding="none" className="px-4 py-0.5">
          <ul aria-label={copy.goalsLabel}>
            {view.goals.map((goal) => (
              <GoalRow key={goal.id} goal={goal} />
            ))}
          </ul>
        </Card>
      ) : (
        <ul
          aria-label={copy.goalsLabel}
          className="grid grid-cols-2 gap-4 xl:grid-cols-4"
        >
          {view.goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} actions={actions} />
          ))}
        </ul>
      )}

      <div
        className={cn(
          'grid grid-cols-1 items-start gap-3 md:gap-4',
          suggestion && 'lg:grid-cols-[minmax(0,1fr)_380px]',
        )}
      >
        <TransfersCard
          rows={listTransfers(
            view,
            screen.walletName,
            screen.timezone,
            language,
          )}
          walletsFailed={screen.walletsFailed}
          onRetryWallets={screen.retryWallets}
        />
        {suggestion ? (
          <SuggestionBlock suggestion={suggestion} actions={actions} />
        ) : null}
      </div>
    </>
  );
}
