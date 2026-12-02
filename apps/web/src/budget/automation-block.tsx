/** "Quy tắc tự động" at the end of S04 (S-Budget-Desktop; ADR-040). */
import type { BudgetMethod } from '@fintrack/shared';
import { Button, Card, cn } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Switch } from '../ai-providers/switch.js';
import { moveBudgetLeftover, updateBudgetAutomation } from '../lib/api.js';
import { useActiveWorkspace, useWalletsQuery } from '../lib/workspace.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { useIsMobileViewport } from '../transactions/transaction-detail.js';
import { useAutomationQuery, useAutomationWrite } from './automation.js';
import { AUTOMATION_COPY, offerText, splitTitle } from './copy.js';
import { LeftoverSheet } from './leftover-sheet.js';

const ROW = 'flex items-center gap-3.5 border-t-2 border-ink-100 py-3.5';

function Row({
  title,
  text,
  children,
  className,
}: {
  title: string;
  text: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(ROW, className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body-sm font-semibold text-ink-900">{title}</span>
        <span className="text-small text-ink-500">{text}</span>
      </div>
      {children}
    </div>
  );
}

export function AutomationBlock({
  workspaceId,
  method,
  periodStart,
}: {
  workspaceId: string;
  method: BudgetMethod;
  /** The first day of the open period, which the split may have set. */
  periodStart: string;
}) {
  const workspace = useActiveWorkspace();
  const isOwner = workspace.workspace?.role === 'owner';
  const phone = useIsMobileViewport();
  const query = useAutomationQuery(workspaceId);
  const walletsQuery = useWalletsQuery(workspaceId);
  const writes = useAutomationWrite(
    workspaceId,
    workspace.userId,
    AUTOMATION_COPY.conflict,
    AUTOMATION_COPY.failed,
  );
  const [moving, setMoving] = useState(false);
  const automation = query.data;
  // An offer that went away, because it was moved or is old, leaves no sheet
  // behind to open by itself at the next one.
  if (moving && automation && !automation.leftover) setMoving(false);
  const sheetOpen = moving && Boolean(automation?.leftover);
  const ratio = method === 'jars' || method === 'fifty_thirty_twenty';
  const wallets = (walletsQuery.data ?? []).filter(
    (wallet) => wallet.type !== 'credit',
  );

  return (
    <section aria-label={AUTOMATION_COPY.title} className="flex flex-col">
      <Card className="flex flex-col gap-0 p-6">
        <h2 className="pb-3 text-h3 font-bold tracking-[-0.02em] text-ink-900">
          {AUTOMATION_COPY.title}
        </h2>

        {!automation ? (
          query.isError ? (
            <div className="flex flex-col items-start gap-2 border-t-2 border-ink-100 pt-3.5">
              <p role="alert" className="text-body-sm font-semibold">
                {AUTOMATION_COPY.loadError}
              </p>
              <Button
                variant="secondary"
                size="md"
                className="h-11"
                onClick={() => void query.refetch()}
                aria-label={`${AUTOMATION_COPY.retry}: ${AUTOMATION_COPY.loadError}`}
              >
                {AUTOMATION_COPY.retry}
              </Button>
            </div>
          ) : (
            <div
              role="status"
              aria-label={AUTOMATION_COPY.loading}
              className="h-24 animate-pulse rounded-md bg-ink-100"
            />
          )
        ) : (
          <>
            {ratio ? (
              <Row
                title={splitTitle(method)}
                text={
                  automation.splitPeriodStart === periodStart
                    ? AUTOMATION_COPY.splitDone
                    : AUTOMATION_COPY.splitText
                }
              >
                <Switch
                  checked={automation.splitOnPayday}
                  disabled={!isOwner || writes.pending}
                  label={splitTitle(method)}
                  onChange={(checked) =>
                    void writes.run(() =>
                      updateBudgetAutomation(workspaceId, {
                        splitOnPayday: checked,
                      }),
                    )
                  }
                />
              </Row>
            ) : null}

            <Link
              to={NOTIFICATION_SETTINGS_PATH}
              className={cn(
                ROW,
                'rounded-md outline-hidden hover:bg-ink-50 focus-visible:shadow-button-ring',
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-sm font-semibold text-ink-900">
                  {AUTOMATION_COPY.alertTitle}
                </span>
                <span className="text-small text-ink-500">
                  {AUTOMATION_COPY.alertText}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-[18px] text-ink-500"
                strokeWidth={2.4}
              />
            </Link>

            <Row
              title={AUTOMATION_COPY.leftoverTitle}
              text={AUTOMATION_COPY.leftoverText}
            >
              <Switch
                checked={automation.suggestLeftover}
                disabled={!isOwner || writes.pending}
                label={AUTOMATION_COPY.leftoverTitle}
                onChange={(checked) =>
                  void writes.run(() =>
                    updateBudgetAutomation(workspaceId, {
                      suggestLeftover: checked,
                    }),
                  )
                }
              />
            </Row>

            {isOwner && automation.leftover ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tint-green-bg px-4 py-3">
                <span className="text-body-sm font-semibold text-ink-900">
                  {offerText(automation.leftover, automation.leftover.amount)}
                </span>
                <Button
                  variant="primary"
                  size="md"
                  className="h-11 font-bold"
                  onClick={() => {
                    writes.clearError();
                    setMoving(true);
                  }}
                >
                  {AUTOMATION_COPY.offerAction}
                </Button>
              </div>
            ) : null}

            {!isOwner ? (
              <p className="border-t-2 border-ink-100 pt-3.5 text-small text-ink-600">
                {AUTOMATION_COPY.memberNote}
              </p>
            ) : null}
            {writes.error && !sheetOpen ? (
              <p
                role="alert"
                className="pt-2 text-small font-semibold text-danger-fg"
              >
                {writes.error}
              </p>
            ) : null}
          </>
        )}
      </Card>

      {sheetOpen && automation?.leftover ? (
        <LeftoverSheet
          offer={automation.leftover}
          phone={phone}
          wallets={wallets}
          pending={writes.pending}
          error={writes.error}
          onClose={() => setMoving(false)}
          onSubmit={(move) =>
            void writes
              .run(
                () =>
                  moveBudgetLeftover(workspaceId, {
                    periodStart: automation.leftover!.periodStart,
                    ...move,
                  }),
                { movesMoney: true },
              )
              .then((done) => {
                if (done) setMoving(false);
              })
          }
        />
      ) : null}
    </section>
  );
}
