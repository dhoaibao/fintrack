/**
 * What the owner can do on S05, for both of its screens: the sheets, and the
 * one-click changes of a card's switch and of the suggestion.
 */
import type {
  Goal,
  GoalContributionInput,
  GoalKind,
  GoalsView,
  UpdateGoalInput,
} from '@fintrack/shared';
import { Button, Skeleton, useCopy, useLanguage, useToast } from '@fintrack/ui';
import { useRef, useState } from 'react';
import { updateGoal } from '../lib/api.js';
import { useWalletsQuery } from '../lib/workspace.js';
import { FormOverlay } from '../shell/form-overlay.js';
import { ContributionForm } from './contribution-form.js';
import { GOALS_COPY } from './copy.js';
import { errorMessage } from './fields.js';
import { CONTRIBUTION_COPY, FORM_COPY, NOTICES } from './form-copy.js';
import { GoalForm, goalFormTitle } from './goal-form-sheet.js';
import { useGoalWrite } from './queries.js';

type Opening =
  | {
      type: 'form';
      kind: GoalKind;
      goalId: string | null;
      turnOnAuto?: { amount: bigint | null };
    }
  | {
      type: 'money';
      goalId: string;
      direction: GoalContributionInput['direction'];
    };

export interface GoalActions {
  create: (kind: GoalKind) => void;
  edit: (goal: Goal) => void;
  move: (goal: Goal, direction: GoalContributionInput['direction']) => void;
  /** A card's switch: at once when everything is set, else through the form. */
  toggleAuto: (goal: Goal) => void;
  raiseAuto: (goal: Goal) => void;
  postpone: (goal: Goal) => void;
  /** While a one-click change is on its way. */
  busy: boolean;
}

function WalletsState({
  failed,
  onRetry,
}: {
  failed: boolean;
  onRetry: () => void;
}) {
  const copy = useCopy(GOALS_COPY);
  const formCopy = useCopy(FORM_COPY);
  return failed ? (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <p role="alert" className="text-small text-text-2">
        {formCopy.walletsError}
      </p>
      <Button variant="secondary" onClick={onRetry} className="max-md:h-11">
        {copy.retry}
      </Button>
    </div>
  ) : (
    <div
      role="status"
      aria-label={formCopy.walletsLoading}
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-10 w-full rounded-control" />
      <Skeleton className="h-32 w-full rounded-notice" />
    </div>
  );
}

export function useGoalActions({
  userId,
  workspaceId,
  timezone,
  view,
  onRemoved,
}: {
  userId: string | null;
  workspaceId: string | null;
  timezone: string;
  view: GoalsView | undefined;
  onRemoved?: () => void;
}) {
  const { toast } = useToast();
  const copy = useCopy(GOALS_COPY);
  const formCopy = useCopy(FORM_COPY);
  const contribution = useCopy(CONTRIBUTION_COPY);
  const notices = useCopy(NOTICES);
  const language = useLanguage();
  const wallets = useWalletsQuery(workspaceId);
  const writes = useGoalWrite(userId ?? '', workspaceId ?? '');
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
  const closeOpening = (id: number) => () => {
    if (latest.current === id) setOpen(false);
  };

  const form = (
    goal: Goal,
    turnOnAuto?: { amount: bigint | null },
  ): Opening => ({
    type: 'form',
    kind: goal.kind,
    goalId: goal.id,
    turnOnAuto,
  });

  async function change(goal: Goal, patch: UpdateGoalInput, notice: string) {
    if (!workspaceId) return;
    // Also the retry of its own failure, pressed at any later time: the guard
    // is the shared one, not what this render saw.
    const outcome = await writes.run(() =>
      updateGoal(workspaceId, goal.id, patch),
    );
    if (!outcome) return;
    if (outcome.ok) {
      toast({ tone: 'compact', title: notice });
    } else {
      toast({
        tone: 'error',
        title: errorMessage(outcome.cause),
        action: {
          label: copy.retry,
          onClick: () => void change(goal, patch, notice),
        },
      });
    }
  }

  const actions: GoalActions = {
    create: (kind) => show({ type: 'form', kind, goalId: null }),
    edit: (goal) => show(form(goal)),
    move: (goal, direction) =>
      show({ type: 'money', goalId: goal.id, direction }),
    toggleAuto: (goal) => {
      const { auto } = goal;
      if (!auto) {
        show(form(goal, { amount: goal.neededPerMonth || null }));
        return;
      }
      const { amount, day, walletId, enabled } = auto;
      void change(
        goal,
        { auto: { amount, day, walletId, enabled: !enabled } },
        enabled ? notices.autoOff : notices.autoOn,
      );
    },
    raiseAuto: (goal) => {
      const needed = goal.neededPerMonth!;
      const { auto } = goal;
      if (!auto) {
        show(form(goal, { amount: needed }));
        return;
      }
      void change(
        goal,
        {
          auto: {
            amount: needed,
            day: auto.day,
            walletId: auto.walletId,
            enabled: true,
          },
        },
        notices.raised,
      );
    },
    postpone: (goal) =>
      void change(goal, { deadline: goal.projectedMonth! }, notices.postponed),
    busy: writes.pending,
  };

  const what = opening.what;
  const goal =
    what && what.goalId !== null
      ? ([view?.emergency, ...(view?.goals ?? [])].find(
          (each) => each?.id === what.goalId,
        ) ?? null)
      : null;
  // A goal that is gone, as after its delete, has no form to show.
  const ready =
    what !== null &&
    view !== undefined &&
    userId !== null &&
    workspaceId !== null &&
    (what.goalId === null || goal !== null);
  const onSaved = (title: string) => toast({ tone: 'compact', title });

  const title = !what
    ? ''
    : what.type === 'form'
      ? goalFormTitle(what.kind, what.goalId !== null, language)
      : what.direction === 'in'
        ? contribution.addTitle(goal?.name ?? '')
        : contribution.takeTitle(goal?.name ?? '');
  const description =
    what?.type === 'money' ? contribution.description : formCopy.description;

  const sheet = (
    <FormOverlay
      open={open && ready}
      // A write on its way answers into this form, so it stays until then.
      onOpenChange={(next) => {
        if (!next && writes.isRunning()) return;
        setOpen(next);
      }}
      title={title}
      hint={what?.type === 'form' ? formCopy.description : null}
      description={description}
    >
      {!ready ? null : wallets.data === undefined ? (
        // Both forms need the wallets, and say so where they would stand.
        <WalletsState
          failed={wallets.isError}
          onRetry={() => void wallets.refetch()}
        />
      ) : what.type === 'form' ? (
        <GoalForm
          key={opening.id}
          userId={userId}
          workspaceId={workspaceId}
          timezone={timezone}
          view={view}
          wallets={wallets.data}
          kind={what.kind}
          goal={goal}
          turnOnAuto={what.turnOnAuto}
          onClose={closeOpening(opening.id)}
          onSaved={onSaved}
          onRemoved={onRemoved}
        />
      ) : goal ? (
        <ContributionForm
          key={opening.id}
          userId={userId}
          workspaceId={workspaceId}
          goal={goal}
          direction={what.direction}
          onDirectionChange={(direction) =>
            setOpening({ id: opening.id, what: { ...what, direction } })
          }
          wallets={wallets.data}
          onClose={closeOpening(opening.id)}
          onSaved={onSaved}
        />
      ) : null}
    </FormOverlay>
  );

  return { actions, sheet };
}
