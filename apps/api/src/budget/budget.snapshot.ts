import type {
  BudgetBucketRole,
  BudgetMethod,
  BudgetPeriod,
  BucketStatus,
} from '@fintrack/shared';
import type { BudgetPlanStatus } from './budget.schema.js';

/** A closed period's bucket, frozen; money is a digit string, as JSON has no bigint. */
export interface BudgetSnapshotBucket {
  id: string;
  parentId: string | null;
  key: string | null;
  role: BudgetBucketRole;
  name: string;
  shareBps: number | null;
  limit: string;
  spent: string;
  expected: string;
  status: BucketStatus | null;
}

/** The bucket that a category was counted in when the period closed. */
export interface BudgetSnapshotMapping {
  categoryId: string;
  bucketId: string;
}

/** A category that the method did not map, on its own line. */
export interface BudgetSnapshotLine {
  categoryId: string;
  name: string;
  spent: string;
}

/**
 * The limits, the mapping, and the spending of a period as it was closed
 * (ADR-032). No period is closed any more (ADR-105): this is the type of a
 * column that stays for the image before it. A transaction recorded later with an earlier date leaves it alone,
 * so reading the period again returns the same image.
 */
export interface BudgetSnapshot {
  method: BudgetMethod;
  /** The plan revision the period closed with. */
  revision: number;
  /** A zero-based draft stays a draft in its own image. */
  status: BudgetPlanStatus;
  income: string;
  startDay: number;
  /** The bounds the period was closed with, so a later schedule keeps them. */
  period: BudgetPeriod;
  /** Every đồng of spending of the period, mapped or not. */
  spentTotal: string;
  /** Absent in a period closed before savings were counted (ADR-095). */
  setAside?: string;
  buckets: BudgetSnapshotBucket[];
  mapping: BudgetSnapshotMapping[];
  unmapped: BudgetSnapshotLine[];
  unassigned: string;
}
