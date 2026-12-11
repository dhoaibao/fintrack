/** The phone's way between the plan screens, which share the tab "Kế hoạch". */
import { useCopy } from '@fintrack/ui';
import { DEBTS_PATH } from '../debts/path.js';
import { LinkTabs, type LinkTab } from '../shell/link-tabs.js';
import { GOALS_COPY } from './copy.js';
import { GOALS_PATH } from './path.js';

export function PlanSwitch({
  current,
}: {
  current: 'budget' | 'goals' | 'debts';
}) {
  const copy = useCopy(GOALS_COPY);
  const items: readonly LinkTab[] = [
    { key: 'budget', to: '/budget', label: copy.planBudget },
    { key: 'goals', to: GOALS_PATH, label: copy.planGoals },
    { key: 'debts', to: DEBTS_PATH, label: copy.planDebts },
  ];
  return (
    <LinkTabs
      label={copy.planLabel}
      items={items}
      current={current}
      className="md:hidden"
    />
  );
}
