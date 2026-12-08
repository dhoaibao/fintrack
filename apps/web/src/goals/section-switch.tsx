/** The phone's way between the plan screens, which share the tab "Kế hoạch". */
import { DEBTS_PATH } from '../debts/path.js';
import { LinkTabs, type LinkTab } from '../shell/link-tabs.js';
import { GOALS_COPY } from './copy.js';
import { GOALS_PATH } from './path.js';

const ITEMS: readonly LinkTab[] = [
  { key: 'budget', to: '/budget', label: GOALS_COPY.planBudget },
  { key: 'goals', to: GOALS_PATH, label: GOALS_COPY.planGoals },
  { key: 'debts', to: DEBTS_PATH, label: GOALS_COPY.planDebts },
];

export function PlanSwitch({
  current,
}: {
  current: 'budget' | 'goals' | 'debts';
}) {
  return (
    <LinkTabs
      label={GOALS_COPY.planLabel}
      items={ITEMS}
      current={current}
      className="md:hidden"
    />
  );
}
