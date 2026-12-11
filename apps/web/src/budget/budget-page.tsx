import { Button, Card, Skeleton, useCopy, useLanguage } from '@fintrack/ui';
import { PHONE_QUERY, useMediaQuery } from '../lib/use-media-query.js';
import { useActiveWorkspace } from '../lib/workspace.js';
import { BudgetHeader } from './budget-header.js';
import { BUDGET_COPY, periodLine } from './copy.js';
import { MethodSwitch, PlanScreen } from './plan-screen.js';
import { useBudgetQuery, useBudgetWrite } from './queries.js';
import { SetupBody, StartButton, useSetup } from './setup-screen.js';

/** The placeholders of the summary, the note, and the cards, in their order. */
function BudgetSkeleton() {
  const copy = useCopy(BUDGET_COPY);
  return (
    <div
      aria-label={copy.loading}
      role="status"
      className="flex flex-col gap-3 md:gap-6"
    >
      <Skeleton className="h-44 w-full rounded-card" />
      <Skeleton className="h-18 w-full rounded-notice" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((card) => (
          <Skeleton key={card} className="h-40 rounded-card" />
        ))}
      </div>
      <span className="text-caption font-medium text-text-muted">
        {copy.loadingText}
      </span>
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const copy = useCopy(BUDGET_COPY);
  return (
    <Card
      padding="none"
      className="flex flex-col items-center gap-3 px-4 py-10 text-center"
    >
      <p role="alert" className="text-body font-semibold text-text">
        {copy.loadError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {copy.retry}
      </Button>
    </Card>
  );
}

/**
 * /budget: S08 while the workspace has no plan, S04 once it has one. The screen
 * reads the plan of the open period; a closed period is only read on its own.
 * One header stands over every state, so what it holds is never remounted.
 */
export function BudgetPage() {
  const copy = useCopy(BUDGET_COPY);
  const language = useLanguage();
  const workspace = useActiveWorkspace();
  const workspaceId = workspace.workspaceId ?? undefined;
  const budget = useBudgetQuery(workspaceId);
  const write = useBudgetWrite(workspaceId);
  const phone = useMediaQuery(PHONE_QUERY);
  const view = budget.data;
  const plan = view?.plan ?? null;
  const setup = useSetup(view);
  const settingUp = view !== undefined && plan === null;
  const failed =
    view === undefined && (budget.isError || Boolean(workspace.error));

  function retry() {
    if (workspace.error) void workspace.refetch();
    void budget.refetch();
  }

  const start =
    settingUp && workspaceId ? (
      <StartButton
        workspaceId={workspaceId}
        setup={setup}
        write={write}
        phone={phone}
      />
    ) : null;

  return (
    <section className="flex flex-col gap-3 max-md:px-4 max-md:pt-5 md:gap-6">
      <BudgetHeader
        phone={phone}
        title={settingUp ? copy.setupTitle : copy.title}
        line={
          settingUp
            ? phone
              ? copy.setupShort
              : copy.setupLine
            : plan && view
              ? periodLine(
                  view.period,
                  plan.method,
                  view.closedAt !== null,
                  language,
                )
              : ''
        }
        switcher={
          settingUp || failed ? null : (
            <MethodSwitch
              workspaceId={workspaceId}
              method={plan?.method ?? null}
              disabled={!plan || write.pending || view?.closedAt !== null}
              write={write}
            />
          )
        }
        action={phone ? null : start}
      />

      {failed ? (
        <LoadError onRetry={retry} />
      ) : !view || !workspaceId ? (
        <BudgetSkeleton />
      ) : plan ? (
        <PlanScreen workspaceId={workspaceId} view={view} write={write} />
      ) : (
        <>
          <SetupBody view={view} setup={setup} error={write.error} />
          {phone ? (
            // Above the bar of the phone, where the board sets it.
            <div className="sticky bottom-24 z-10">{start}</div>
          ) : null}
        </>
      )}
    </section>
  );
}
