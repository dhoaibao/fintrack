/** The one place that puts expense categories into jars (ADR-105). */
import type { BudgetView, Category } from '@fintrack/shared';
import {
  Button,
  Card,
  Select,
  Skeleton,
  cn,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { useEffect, useRef, type RefObject } from 'react';
import { setBudgetMapping } from '../lib/api.js';
import { useActiveWorkspace, useCategoriesQuery } from '../lib/workspace.js';
import { NOTICE } from '../shell/form-overlay.js';
import { BUDGET_COPY, CARD_COPY, shortVnd } from './copy.js';
import { useSavedChoices } from './queries.js';

const NONE = 'none';
const GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2';

const fieldId = (categoryId: string) => `budget-category-${categoryId}`;

export function CategoryCard({
  workspaceId,
  view,
  month,
  headingRef,
}: {
  workspaceId: string;
  view: BudgetView;
  /** The earlier month that `view` holds; null for the current one. */
  month: string | null;
  /** Takes the focus when the summary leads here. */
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const copy = useCopy(BUDGET_COPY);
  const words = useCopy(CARD_COPY);
  const language = useLanguage();
  const isOwner = useActiveWorkspace().workspace?.role === 'owner';
  const categories = useCategoriesQuery(workspaceId);
  const { waiting, choose, error } = useSavedChoices<string>(
    workspaceId,
    month,
  );
  const changed = useRef<string | null>(null);

  // A category that is assigned moves to the other group, which takes the focus
  // off its field; it is given back once the field stands there.
  useEffect(() => {
    if (changed.current === null) return;
    if (document.activeElement !== document.body) return;
    document.getElementById(fieldId(changed.current))?.focus();
    changed.current = null;
  }, [view.mapping]);

  const bucketOf = new Map(
    view.mapping.map((line) => [line.categoryId, line.bucketId]),
  );
  const options = [
    { value: NONE, label: words.waiting },
    ...view.buckets
      .filter((bucket) => bucket.parentId === null)
      .flatMap((jar) => [
        { value: jar.id, label: jar.name },
        ...view.buckets
          .filter((bucket) => bucket.parentId === jar.id)
          .map((bucket) => ({
            value: bucket.id,
            label: `— ${bucket.name}`,
          })),
      ]),
  ];
  const expenses = (categories.data ?? []).filter(
    (category) => category.kind === 'expense',
  );
  const unassigned = expenses.filter((category) => !bucketOf.has(category.id));
  const assigned = expenses.filter((category) => bucketOf.has(category.id));
  const spent = view.unmapped.reduce((sum, line) => sum + line.spent, 0n);

  const field = (category: Category) => (
    <Select
      key={category.id}
      id={fieldId(category.id)}
      label={category.name}
      options={options}
      value={waiting.get(category.id) ?? bucketOf.get(category.id) ?? NONE}
      disabled={!isOwner}
      className="max-md:h-11"
      onValueChange={(bucketId) => {
        changed.current = category.id;
        choose(category.id, bucketId, () =>
          setBudgetMapping(
            workspaceId,
            category.id,
            bucketId === NONE ? null : bucketId,
            month,
          ),
        );
      }}
    />
  );

  return (
    <section aria-label={words.categories} className="flex min-w-0 flex-col">
      <Card className="flex flex-col gap-3 max-md:p-4">
        <div className="flex flex-col gap-1">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="scroll-mt-4 text-card-title text-text outline-hidden"
          >
            {words.categories}
          </h2>
          <p className="text-small text-text-muted">
            {isOwner ? words.categoriesText : words.categoriesMember}
          </p>
        </div>

        {error ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {error}
          </p>
        ) : null}

        {!categories.data ? (
          categories.isError ? (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-small text-text-2">
                {copy.categoriesError}
              </p>
              <Button
                variant="secondary"
                className="max-md:h-11"
                onClick={() => void categories.refetch()}
              >
                {copy.retry}
              </Button>
            </div>
          ) : (
            <div
              role="status"
              aria-label={copy.categoriesLoading}
              className="flex flex-col gap-3"
            >
              <Skeleton className="h-10 w-full rounded-control" />
              <Skeleton className="h-10 w-full rounded-control" />
            </div>
          )
        ) : (
          <>
            {unassigned.length > 0 ? (
              <div
                role="group"
                aria-label={words.waiting}
                className="flex flex-col gap-3 rounded-icon bg-warning-soft p-3.5"
              >
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-small text-warning">
                  <strong className="font-semibold">{words.waiting}</strong>
                  <span className="font-medium">
                    {words.waitingCount(
                      unassigned.length,
                      shortVnd(spent, language),
                    )}
                  </span>
                </p>
                <div className={GRID}>{unassigned.map(field)}</div>
              </div>
            ) : null}
            {assigned.length > 0 ? (
              <div className={GRID}>{assigned.map(field)}</div>
            ) : null}
          </>
        )}
      </Card>
    </section>
  );
}
