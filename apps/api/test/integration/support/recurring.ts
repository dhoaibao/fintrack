import { recurringRuleSchema, type RecurringRule } from '@fintrack/shared';
import type { INestApplication } from '@nestjs/common';
import type { Db } from '../../../src/database/types.js';
import { signUpAndSignIn } from './auth-session.js';

const DAY_MS = 86_400_000;

/** The day in the workspace timezone of a new workspace. */
export function localToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** A signed-in owner of a new workspace, with a wallet and categories. */
export async function recurringMember(
  app: INestApplication,
  db: Db,
  name: string,
  ip: string,
) {
  const { agent, user } = await signUpAndSignIn({ app, db, name, ip });
  const list = await agent.get('/api/workspaces').expect(200);
  const workspaceId = list.body.workspaces[0].id as string;
  const base = `/api/workspaces/${workspaceId}`;
  const wallets = await agent.get(`${base}/wallets`).expect(200);
  const walletId = wallets.body.wallets[0].id as string;
  const listed = await agent.get(`${base}/categories`).expect(200);
  const byName = new Map(
    (listed.body.categories as { id: string; name: string }[]).map(
      (category) => [category.name, category.id],
    ),
  );
  const foodId = byName.get('Ăn uống')!;
  const salaryId = byName.get('Lương')!;
  const rules = `${base}/recurring-rules`;

  const ruleInput = (values: Record<string, unknown> = {}) => ({
    kind: 'expense',
    amount: '45000',
    walletId,
    categoryId: foodId,
    rrule: 'FREQ=DAILY',
    startsOn: localToday(),
    ...values,
  });

  async function createRule(
    values: Record<string, unknown> = {},
  ): Promise<RecurringRule> {
    const response = await agent.post(rules).send(ruleInput(values));
    if (response.status !== 201) {
      throw new Error(`No rule: ${JSON.stringify(response.body)}`);
    }
    return recurringRuleSchema.parse(response.body);
  }

  return {
    agent,
    userId: user.id,
    workspaceId,
    walletId,
    foodId,
    salaryId,
    base,
    rules,
    ruleInput,
    createRule,
  };
}
