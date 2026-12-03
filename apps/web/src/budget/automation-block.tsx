/** "Quy tắc tự động" of S04 (ADR-040), as redesigned (ADR-051). */
import type { BudgetMethod } from '@fintrack/shared';
import { Button, Card, cn, Skeleton, Switch } from '@fintrack/ui';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { moveBudgetLeftover, updateBudgetAutomation } from '../lib/api.js';
import { pickableWallets } from '../lib/wallets.js';
import { useActiveWorkspace, useWalletsQuery } from '../lib/workspace.js';
import { NOTIFICATION_SETTINGS_PATH } from '../notifications/path.js';
import { useAutomationQuery, useAutomationWrite } from './automation.js';
import { AUTOMATION_COPY, offerText, splitTitle } from './copy.js';
import { LeftoverSheet } from './leftover-sheet.js';

const ROW = 'flex min-h-15 items-center gap-3 border-t border-border py-2';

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
        <span className="text-body font-semibold text-text">{title}</span>
        <span className="text-caption font-medium text-text-muted">{text}</span>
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
  const wallets = pickableWallets(walletsQuery.data ?? []).filter(
    (wallet) => wallet.type !== 'credit',
  );

  return (
    <section aria-label={AUTOMATION_COPY.title} className="flex flex-col">
      <Card className="flex flex-col max-md:p-4">
        <h2 className="pb-1 text-card-title text-text">
          {AUTOMATION_COPY.title}
        </h2>

        {!automation ? (
          query.isError ? (
            <div className="flex flex-col items-start gap-2 pt-2">
              <p role="alert" className="text-small text-text-2">
                {AUTOMATION_COPY.loadError}
              </p>
              <Button
                variant="secondary"
                className="max-md:h-11"
                onClick={() => void query.refetch()}
                aria-label={`${AUTOMATION_COPY.retry}: ${AUTOMATION_COPY.loadError}`}
              >
                {AUTOMATION_COPY.retry}
              </Button>
            </div>
          ) : (
            <div role="status" aria-label={AUTOMATION_COPY.loading}>
              <Skeleton className="h-24 w-full rounded-icon" />
            </div>
          )
        ) : (
          // The rows are parted by lines; the first stands under the title.
          <div className="flex flex-col [&>*:first-child]:border-t-0">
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
                'outline-hidden hover:bg-surface-2 focus-visible:shadow-halo-button',
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body font-semibold text-text">
                  {AUTOMATION_COPY.alertTitle}
                </span>
                <span className="text-caption font-medium text-text-muted">
                  {AUTOMATION_COPY.alertText}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-4 flex-none text-text-muted"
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
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-success/30 bg-success-soft px-3.5 py-3">
                <span className="text-small leading-[19px] font-semibold text-text">
                  {offerText(automation.leftover, automation.leftover.amount)}
                </span>
                <Button
                  size="sm"
                  className="max-md:h-11"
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
              <p className="border-t border-border pt-3 text-small text-text-muted">
                {AUTOMATION_COPY.memberNote}
              </p>
            ) : null}
            {writes.error && !sheetOpen ? (
              <p
                role="alert"
                className="pt-2 text-small font-semibold text-danger"
              >
                {writes.error}
              </p>
            ) : null}
          </div>
        )}
      </Card>

      {automation?.leftover ? (
        <LeftoverSheet
          open={sheetOpen}
          offer={automation.leftover}
          wallets={{
            data: walletsQuery.data ? wallets : undefined,
            failed: walletsQuery.isError,
            retry: () => void walletsQuery.refetch(),
          }}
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
