import {
  SAVING_JAR_KEYS,
  allocate,
  bucketStatus,
  expectedSpend,
  type BudgetBucketRole,
  type BudgetBucketView,
  type BudgetMethod,
  type BudgetPace,
  type BudgetUnmappedLine,
  type Category,
} from '@fintrack/shared';

/** A stored bucket, as the read and the write side both see it. */
export interface BudgetBucketRow {
  id: string;
  parentId: string | null;
  key: string | null;
  role: BudgetBucketRole;
  name: string;
  shareBps: number | null;
  limitAmount: bigint;
  position: number;
}

/** The whole income that the groups of a method share. */
const WHOLE_INCOME_BPS = 10_000;

/**
 * What each bucket holds of its own, from the mapping of its method. Every
 * đồng of a category lands in one bucket, so a regrouping never counts twice.
 */
export function spendingByBucket(
  mapping: ReadonlyMap<string, string>,
  spending: ReadonlyMap<string, bigint>,
): Map<string, bigint> {
  const own = new Map<string, bigint>();
  for (const [categoryId, amount] of spending) {
    const bucketId = mapping.get(categoryId);
    if (!bucketId) continue;
    own.set(bucketId, (own.get(bucketId) ?? 0n) + amount);
  }
  return own;
}

/**
 * The limit of every bucket. A group splits the income by its share, and the
 * largest remainders take the leftover đồng, so the groups add up to the income
 * exactly. A share total that is not the whole income can only come from data
 * written before the rule; it is read proportionally, never refused.
 */
export function limitsOf(
  income: bigint,
  buckets: readonly BudgetBucketRow[],
): Map<string, bigint> {
  const limits = new Map<string, bigint>();
  const groups = buckets.filter((bucket) => bucket.shareBps !== null);
  const shares = groups.map((bucket) => bucket.shareBps ?? 0);
  const whole =
    shares.reduce((sum, share) => sum + share, 0) === WHOLE_INCOME_BPS;
  const split = whole ? allocate(income, shares) : null;

  groups.forEach((bucket, index) => {
    limits.set(
      bucket.id,
      split !== null
        ? split[index]!
        : (income * BigInt(shares[index] ?? 0)) / BigInt(WHOLE_INCOME_BPS),
    );
  });
  for (const bucket of buckets) {
    if (bucket.shareBps === null) limits.set(bucket.id, bucket.limitAmount);
  }
  return limits;
}

/** The spending of every bucket, with a child's added to its parent's. */
export function spentTotals(
  buckets: readonly BudgetBucketRow[],
  own: ReadonlyMap<string, bigint>,
): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const bucket of buckets) {
    totals.set(bucket.id, own.get(bucket.id) ?? 0n);
  }
  // The plan keeps one level: an envelope belongs to a jar or to the top.
  for (const bucket of buckets) {
    if (bucket.parentId === null) continue;
    totals.set(
      bucket.parentId,
      (totals.get(bucket.parentId) ?? 0n) + (own.get(bucket.id) ?? 0n),
    );
  }
  return totals;
}

/** What S04 shows of each bucket of a method. */
export function bucketViewsOf(args: {
  income: bigint;
  buckets: readonly BudgetBucketRow[];
  own: ReadonlyMap<string, bigint>;
  pace: BudgetPace;
}): BudgetBucketView[] {
  const limits = limitsOf(args.income, args.buckets);
  const totals = spentTotals(args.buckets, args.own);

  return args.buckets.map((bucket) => {
    const limit = limits.get(bucket.id) ?? 0n;
    const spent = totals.get(bucket.id) ?? 0n;
    // A jar to set aside has no pace: it is set aside or it is not.
    const kept = bucket.key !== null && SAVING_JAR_KEYS.includes(bucket.key);
    return {
      id: bucket.id,
      parentId: bucket.parentId,
      key: bucket.key,
      role: bucket.role,
      name: bucket.name,
      shareBps: bucket.shareBps,
      limit,
      spent,
      expected: kept ? 0n : expectedSpend(limit, args.pace),
      status: kept ? null : bucketStatus(spent, limit, args.pace),
    };
  });
}

/** What a period set aside: taking out more than was put in saves nothing. */
export function setAsideOf(net: bigint): bigint {
  return net > 0n ? net : 0n;
}

/** The methods that have a jar for savings. */
export function hasSavingsJar(method: BudgetMethod): boolean {
  return method === 'jars' || method === 'fifty_thirty_twenty';
}

/** The savings jar holds what was set aside beside what it spent (ADR-095). */
export function withSetAside(
  buckets: readonly BudgetBucketView[],
  method: BudgetMethod,
  setAside: bigint,
): BudgetBucketView[] {
  return buckets.map((bucket) =>
    hasSavingsJar(method) &&
    bucket.parentId === null &&
    bucket.key === 'savings'
      ? { ...bucket, spent: bucket.spent + setAside }
      : bucket,
  );
}

/** What zero-based has left to place, never below zero. */
export function unassignedOf(
  income: bigint,
  buckets: readonly BudgetBucketView[],
): bigint {
  const assigned = buckets
    .filter((bucket) => bucket.parentId === null)
    .reduce((sum, bucket) => sum + bucket.limit, 0n);
  const left = income - assigned;
  return left > 0n ? left : 0n;
}

/**
 * The categories that the method does not map, each on a line of its own, with
 * what it holds. They are never folded into "Khác": the owner did not classify
 * them, and S04 must not hide that.
 */
export function unmappedLinesOf(
  categories: readonly Category[],
  mapping: ReadonlyMap<string, string>,
  spending: ReadonlyMap<string, bigint>,
): BudgetUnmappedLine[] {
  return categories
    .filter(
      (category) =>
        category.kind === 'expense' &&
        !mapping.has(category.id) &&
        (spending.get(category.id) ?? 0n) > 0n,
    )
    .map((category) => ({
      categoryId: category.id,
      name: category.name,
      spent: spending.get(category.id)!,
    }))
    .sort((a, b) =>
      a.spent === b.spent
        ? a.name.localeCompare(b.name)
        : a.spent > b.spent
          ? -1
          : 1,
    );
}
