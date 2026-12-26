import {
  alertingBuckets,
  debtDueKey,
  idSchema,
  inReminderWindow,
  jarAlertKey,
  notificationPayloadSchema,
  notificationTypes,
  usedPercent,
  type NotificationList,
  type NotificationPayload,
  type NotificationSettings,
  type NotificationType,
  type UpdateNotificationSettingInput,
} from '@fintrack/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { UserDirectoryService } from '../auth/user-directory.service.js';
import { BudgetService } from '../budget/budget.service.js';
import { DB } from '../database/tokens.js';
import type { Db } from '../database/types.js';
import { runInWorkspace } from '../database/workspace-scope.js';
import { DebtService } from '../debt/debt.service.js';
import { WorkspaceAccessService } from '../workspace/workspace-access.service.js';
import {
  APP_ORIGIN,
  EMAIL_ENABLED,
  EMAIL_SENDER,
  type EmailSender,
} from './email-sender.js';
import { buildNotificationEmail } from './notification-email.js';
import { notifications, notificationSettings } from './notification.schema.js';

/** How many notifications the list shows. */
const LIST_LENGTH = 30;

/** How many runs try to send one email. */
const MAX_EMAIL_ATTEMPTS = 3;

/** Something to tell every member about, under its key. */
interface Candidate {
  key: string;
  payload: NotificationPayload;
}

/**
 * Notifications (ADR-038): what the planning run makes and sends, and what each
 * member reads and switches. It reads only its two tables; plans, debts,
 * members, and addresses come from their modules.
 */
@Injectable()
export class NotificationCenterService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly workspaceAccess: WorkspaceAccessService,
    private readonly budget: BudgetService,
    private readonly debtService: DebtService,
    private readonly users: UserDirectoryService,
    @Inject(EMAIL_SENDER) private readonly emailSender: EmailSender,
    @Inject(EMAIL_ENABLED) readonly emailEnabled: boolean,
    @Inject(APP_ORIGIN) private readonly appOrigin: string | null,
  ) {}

  /** The in-app rows of one member in one workspace. */
  private rowsOf(workspaceId: string, userId: string) {
    return and(
      eq(notifications.workspaceId, workspaceId),
      eq(notifications.userId, userId),
      eq(notifications.inApp, true),
    );
  }

  async list(workspaceId: string, userId: string): Promise<NotificationList> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const mine = this.rowsOf(validWorkspaceId, idSchema.parse(userId));
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(mine)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(LIST_LENGTH),
      this.db
        .select({ unread: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(mine, isNull(notifications.readAt))),
    ]);
    return {
      notifications: rows.map((row) => ({
        id: row.id,
        payload: notificationPayloadSchema.parse(row.payload),
        createdAt: row.createdAt.toISOString(),
        read: row.readAt !== null,
      })),
      unread: counted?.unread ?? 0,
    };
  }

  async markAllRead(
    workspaceId: string,
    userId: string,
  ): Promise<NotificationList> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validUserId = idSchema.parse(userId);
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await tx
        .update(notifications)
        .set({ readAt: sql`now()`, updatedAt: new Date() })
        .where(
          and(
            this.rowsOf(validWorkspaceId, validUserId),
            isNull(notifications.readAt),
          ),
        );
    });
    return this.list(validWorkspaceId, validUserId);
  }

  async settings(
    workspaceId: string,
    userId: string,
  ): Promise<NotificationSettings> {
    const rows = await this.db
      .select()
      .from(notificationSettings)
      .where(
        and(
          eq(notificationSettings.workspaceId, idSchema.parse(workspaceId)),
          eq(notificationSettings.userId, idSchema.parse(userId)),
        ),
      );
    return {
      settings: notificationTypes.map((type) => {
        const row = rows.find((each) => each.type === type);
        return { type, inApp: row?.inApp ?? true, email: row?.email ?? true };
      }),
    };
  }

  async setSetting(
    workspaceId: string,
    userId: string,
    type: NotificationType,
    input: UpdateNotificationSettingInput,
  ): Promise<NotificationSettings> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const validUserId = idSchema.parse(userId);
    await runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      await tx
        .insert(notificationSettings)
        .values({
          workspaceId: validWorkspaceId,
          userId: validUserId,
          type,
          ...input,
        })
        .onConflictDoUpdate({
          target: [
            notificationSettings.workspaceId,
            notificationSettings.userId,
            notificationSettings.type,
          ],
          set: { ...input, updatedAt: new Date() },
        });
    });
    return this.settings(validWorkspaceId, validUserId);
  }

  /** The jars of the current month that are past their alert share. */
  private async jarAlerts(workspaceId: string): Promise<Candidate[]> {
    const view = await this.budget.getView(workspaceId);
    return alertingBuckets(view).map((bucket) => ({
      key: jarAlertKey(bucket.id, view.period.start),
      payload: {
        type: 'jar_alert',
        bucketName: bucket.name,
        periodStart: view.period.start,
        periodEnd: view.period.end,
        spent: bucket.spent,
        limit: bucket.limit,
        percent: usedPercent(bucket.spent, bucket.limit),
      },
    }));
  }

  /** The unpaid debts that fall due within the reminder's days. */
  private async debtReminders(workspaceId: string): Promise<Candidate[]> {
    const { today, debts } = await this.debtService.dueList(workspaceId);
    return debts
      .filter(
        (debt) =>
          !debt.paid && debt.amount > 0n && inReminderWindow(debt.dueOn, today),
      )
      .map((debt) => ({
        key: debtDueKey(debt.debtId, debt.dueOn),
        payload: {
          type: 'debt_due',
          debtId: debt.debtId,
          debtName: debt.name,
          kind: debt.kind,
          dueOn: debt.dueOn,
          amount: debt.amount,
        },
      }));
  }

  /**
   * Makes what each member should now be told and has not been. Running it
   * again, or twice at once, makes nothing twice. Returns how many it made.
   */
  async checkWorkspace(workspaceId: string): Promise<number> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    // The two checks read different modules: one that fails must not keep the
    // other's reminders from being made. The first error is thrown at the end,
    // so the planning run still counts the workspace as failed.
    const gathered = await Promise.allSettled([
      this.jarAlerts(validWorkspaceId),
      this.debtReminders(validWorkspaceId),
    ]);
    const candidates = gathered.flatMap((each) =>
      each.status === 'fulfilled' ? each.value : [],
    );
    const failure = gathered.find((each) => each.status === 'rejected');
    const made = await this.makeRows(validWorkspaceId, candidates);
    if (failure) throw failure.reason;
    return made;
  }

  /** Makes the rows of the given candidates for every member. */
  private async makeRows(
    validWorkspaceId: string,
    candidates: Candidate[],
  ): Promise<number> {
    if (candidates.length === 0) return 0;

    const members = await this.workspaceAccess.listMemberIds(validWorkspaceId);
    const switched = await this.db
      .select()
      .from(notificationSettings)
      .where(eq(notificationSettings.workspaceId, validWorkspaceId));

    const rows = members.flatMap((userId) =>
      candidates.flatMap(({ key, payload }) => {
        const own = switched.find(
          (each) => each.userId === userId && each.type === payload.type,
        );
        const inApp = own?.inApp ?? true;
        // With email off in this process, nothing is left to send later.
        const email = (own?.email ?? true) && this.emailEnabled;
        if (!inApp && !email) return [];
        return [
          {
            workspaceId: validWorkspaceId,
            userId,
            type: payload.type,
            key,
            payload: z.encode(notificationPayloadSchema, payload),
            inApp,
            emailState: email ? ('pending' as const) : ('none' as const),
          },
        ];
      }),
    );
    if (rows.length === 0) return 0;

    return runInWorkspace(this.db, validWorkspaceId, async (tx) => {
      const made = await tx
        .insert(notifications)
        .values(rows)
        .onConflictDoNothing()
        .returning({ id: notifications.id });
      return made.length;
    });
  }

  /**
   * The workspaces with an email still to send. This is the module's one query
   * across workspaces (ADR-034), so it reads their ids only.
   */
  async workspacesWithPendingEmail(): Promise<string[]> {
    if (!this.emailEnabled) return [];
    const rows = await this.db
      .selectDistinct({ workspaceId: notifications.workspaceId })
      .from(notifications)
      .where(eq(notifications.emailState, 'pending'))
      .orderBy(asc(notifications.workspaceId));
    return rows.map((row) => row.workspaceId);
  }

  /**
   * Tries each pending email of the workspace once. A send that fails leaves
   * its email for a later run, until its last attempt.
   */
  async sendPendingEmails(
    workspaceId: string,
  ): Promise<{ sent: number; failed: number }> {
    const validWorkspaceId = idSchema.parse(workspaceId);
    const totals = { sent: 0, failed: 0 };
    if (!this.emailEnabled) return totals;

    const tried: string[] = [];
    for (;;) {
      const id = await this.sendNext(validWorkspaceId, tried, totals);
      if (id === null) return totals;
      tried.push(id);
    }
  }

  /**
   * Sends one pending email while it holds the row's lock, which another run
   * skips. Null when none is left.
   */
  private sendNext(
    workspaceId: string,
    tried: readonly string[],
    totals: { sent: number; failed: number },
  ): Promise<string | null> {
    return runInWorkspace(this.db, workspaceId, async (tx) => {
      const [row] = await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.workspaceId, workspaceId),
            eq(notifications.emailState, 'pending'),
            tried.length > 0
              ? notInArray(notifications.id, [...tried])
              : undefined,
          ),
        )
        .orderBy(asc(notifications.createdAt), asc(notifications.id))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!row) return null;

      // The member may have switched email off since the row was made. The
      // switch is read again here, under the row's lock, and off means no send.
      const [setting] = await tx
        .select({ email: notificationSettings.email })
        .from(notificationSettings)
        .where(
          and(
            eq(notificationSettings.workspaceId, workspaceId),
            eq(notificationSettings.userId, row.userId),
            eq(notificationSettings.type, row.type),
          ),
        )
        .limit(1);
      const wanted = setting?.email ?? true;

      const to = wanted
        ? (await this.users.verifiedRecipientsOf([row.userId], tx)).get(
            row.userId,
          )
        : undefined;
      let attempts = row.emailAttempts;
      let state: 'none' | 'pending' | 'sent' | 'failed' = 'none';
      if (to !== undefined) {
        attempts += 1;
        try {
          await this.emailSender.send(
            buildNotificationEmail(
              to.email,
              notificationPayloadSchema.parse(row.payload),
              this.appOrigin,
              undefined,
              to.language,
            ),
          );
          state = 'sent';
          totals.sent += 1;
        } catch {
          // The error may quote the address or the message, so it is dropped.
          state = attempts < MAX_EMAIL_ATTEMPTS ? 'pending' : 'failed';
          totals.failed += 1;
        }
      }
      await tx
        .update(notifications)
        .set({
          emailState: state,
          emailAttempts: attempts,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(notifications.workspaceId, workspaceId),
            eq(notifications.id, row.id),
          ),
        );
      return row.id;
    });
  }
}
