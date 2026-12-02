import { Skeleton } from '@fintrack/ui';
import { useActiveWorkspace } from '../lib/workspace.js';
import { PlanScreen } from './plan-screen.js';
import { useBudgetQuery } from './queries.js';
import { SetupScreen } from './setup-screen.js';

function BudgetSkeleton() {
  return (
    <div
      aria-label="Đang tải ngân sách"
      className="flex flex-col gap-4 lg:gap-5"
    >
      <Skeleton className="h-10 w-56 rounded-xl" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    </div>
  );
}

/**
 * /budget: S08 while the workspace has no plan, S04 once it has one. The screen
 * reads the plan of the open period; a closed period is only read on its own.
 */
export function BudgetPage() {
  const workspace = useActiveWorkspace();
  const workspaceId = workspace.workspaceId ?? undefined;
  const budget = useBudgetQuery(workspaceId);

  if (budget.isPending) return <BudgetSkeleton />;

  if (budget.isError || !budget.data) {
    return (
      <section className="flex flex-col gap-2 px-1">
        <h1 className="text-legacy-h1 font-bold tracking-[-0.03em]">
          Ngân sách
        </h1>
        <p
          className="text-legacy-body font-semibold text-danger-fg"
          role="alert"
        >
          Không tải được ngân sách. Vui lòng thử lại.
        </p>
      </section>
    );
  }

  return budget.data.plan ? (
    <PlanScreen workspaceId={workspaceId!} view={budget.data} />
  ) : (
    <SetupScreen workspaceId={workspaceId!} view={budget.data} />
  );
}
