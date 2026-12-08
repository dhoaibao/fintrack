/** Every Vietnamese string of S05, and the words built from the figures. */
import {
  formatVnd,
  monthOf,
  DEFAULT_EMERGENCY_MONTHS,
  emergencyTarget,
  monthsBetween,
  type Goal,
  type GoalsView,
  type GoalStatus,
  type GoalTransfer,
  type GoalTransferKind,
} from '@fintrack/shared';

export const GOALS_COPY = {
  title: 'Mục tiêu & quỹ',
  phoneTitle: 'Mục tiêu',
  loading: 'Đang tải mục tiêu',
  loadError: 'Không tải được mục tiêu. Vui lòng thử lại.',
  retry: 'Thử lại',
  emptyTitle: 'Chưa có mục tiêu nào',
  emptyOwner:
    'Quỹ khẩn cấp và các mục tiêu cho biết mỗi tháng cần để dành bao nhiêu.',
  emptyMember: 'Chủ sở hữu chưa tạo mục tiêu nào.',
  noFund: 'Chưa có quỹ khẩn cấp',
  noFundText: 'Quỹ khẩn cấp cho biết bạn sống được mấy tháng nếu mất thu nhập.',
  noBasis: 'Cần ít nhất một kỳ chi tiêu trọn vẹn để tính số tháng.',
  noGoals: 'Chưa có mục tiêu nào có hạn.',
  goalsLabel: 'Mục tiêu có hạn',
  totalSaved: 'Tổng đang để dành',
  autoMonthly: 'Tự góp mỗi tháng',
  deadline: 'Hạn',
  neededRow: 'Cần mỗi tháng',
  noAuto: 'Chưa đặt tự góp',
  recentTitle: 'Góp gần đây',
  noRecent: 'Chưa có lần góp nào.',
  detailAuto: 'Tự góp',
  detailFrom: 'Lấy từ',
  detailNeeded: 'Cần để kịp hạn',
  detailAverage: 'Chi trung bình',
  off: 'Tắt',
  notFound: 'Không tìm thấy mục tiêu này.',
  backToList: 'Về danh sách mục tiêu',
  back: 'Quay lại mục tiêu',
  planLabel: 'Kế hoạch',
  planBudget: 'Ngân sách',
  planGoals: 'Mục tiêu',
  planDebts: 'Nợ',
} as const;

export const STATUS_LABELS: Record<GoalStatus, string> = {
  reached: 'Đã đạt',
  on_track: 'Đúng hạn',
  behind: 'Cần góp thêm',
};

/** "8.500.000 ₫". */
export function money(amount: bigint): string {
  return `${formatVnd(amount)} ₫`;
}

/**
 * "15 tr" for a target beside a saved amount, and the full figure when millions
 * with two decimals would not say it exactly.
 */
export function shortMoney(amount: bigint): string {
  if (amount < 1_000_000n || amount % 10_000n !== 0n) return money(amount);
  const hundredths = ((amount % 1_000_000n) / 10_000n)
    .toString()
    .padStart(2, '0')
    .replace(/0+$/, '');
  const whole = formatVnd(amount / 1_000_000n);
  return `${whole}${hundredths && `,${hundredths}`} tr`;
}

/** `YYYY-MM` as "01/2027". */
export function monthText(month: string): string {
  const [year, index] = month.split('-');
  return `${index}/${year}`;
}

/** 36 tenths as "3,6", and a whole number without a decimal. */
export function tenthsText(tenths: number): string {
  const rest = tenths % 10;
  const whole = formatVnd(BigInt(Math.floor(tenths / 10)));
  return rest === 0 ? whole : `${whole},${rest}`;
}

/** The line under the title: when the goals take their auto-contribution. */
export function subtitle(goals: readonly Goal[]): string {
  const days = new Set(
    goals.flatMap((goal) => (goal.auto?.enabled ? [goal.auto.day] : [])),
  );
  const first = 'Quỹ khẩn cấp luôn ở đầu.';
  if (days.size === 0) return first;
  const when =
    days.size === 1
      ? `vào ngày ${[...days][0]} hằng tháng`
      : 'vào ngày đã chọn mỗi tháng';
  return `${first} Các mục tiêu khác tự góp ${when}.`;
}

export function fundHeading(fund: Goal): string {
  return fund.runwayTenths === null
    ? 'Quỹ khẩn cấp'
    : `Quỹ khẩn cấp · đủ sống ${tenthsText(fund.runwayTenths)} tháng`;
}

/** The badge of the fund: when it will be full, if that can be told. */
export function fundProjection(fund: Goal): string | null {
  if (fund.target === null) return null;
  if (fund.saved >= fund.target) return `Đã đủ ${fund.months} tháng`;
  return fund.projectedMonth === null
    ? null
    : `Đủ ${fund.months} tháng vào ${monthText(fund.projectedMonth)}`;
}

export const TRANSFER_LABELS: Record<GoalTransferKind, string> = {
  auto: 'Tự góp',
  manual: 'Góp tay',
  withdraw: 'Rút ra',
};

/** What S05 suggests for one goal that is behind. */
export interface Suggestion {
  goal: Goal;
  title: string;
  text: string;
}

/** The goal that is behind with the nearest deadline, if any. */
export function suggestionOf(
  goals: readonly Goal[],
  today: string,
): Suggestion | null {
  const [goal] = goals
    .filter((each) => each.status === 'behind')
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  if (!goal) return null;

  return {
    goal,
    title:
      goal.monthsLate !== null && goal.monthsLate > 0
        ? `${goal.name} đang chậm ${goal.monthsLate} tháng`
        : `${goal.name} cần góp thêm`,
    text: suggestionText(goal, today),
  };
}

// The words of S05 as redesigned (ADR-052). The helpers above also feed the
// overview and the debts, which keep their own wording.

export const GOALS_PAGE = {
  loadingText: 'Đang tải…',
  search: 'Tìm kiếm',
  emptyLine: 'Chưa có mục tiêu nào',
  offerTitle: 'Bắt đầu với quỹ khẩn cấp',
  createOther: 'Tạo mục tiêu khác',
  fund: 'Quỹ khẩn cấp',
  sinking: 'Mục tiêu có hạn',
  heldAt: 'Giữ tiền ở',
  behindTitle: 'Cần góp thêm để kịp hạn',
  walletsError: 'Không tải được ví.',
  edit: 'Sửa',
} as const;

/** "Quỹ khẩn cấp · đủ sống 4,2 / 6 tháng". */
export function fundCardHeading(fund: Goal): string {
  return fund.runwayTenths === null
    ? GOALS_PAGE.fund
    : `${GOALS_PAGE.fund} · đủ sống ${tenthsText(fund.runwayTenths)} / ${fund.months} tháng`;
}

export function fundBasisLine(fund: Goal, average: bigint | null): string {
  return average === null || fund.target === null
    ? GOALS_COPY.noBasis
    : `Mục tiêu ${money(fund.target)} = ${fund.months} tháng chi tiêu trung bình ${money(average)}`;
}

export function savedNote(view: GoalsView): string {
  const goals = `${view.goals.length} mục tiêu`;
  return view.emergency ? `${goals} + quỹ khẩn cấp` : goals;
}

export function autoNote(count: number): string {
  return `${count} mục tiêu đang tự góp`;
}

/** What the offer of a fund says, with the target it would start from. */
export function offerText(average: bigint | null, phone: boolean): string {
  const target =
    average === null
      ? null
      : money(emergencyTarget(average, DEFAULT_EMERGENCY_MONTHS));
  if (phone) {
    const first = `Nên bắt đầu với quỹ khẩn cấp: ${DEFAULT_EMERGENCY_MONTHS} tháng chi tiêu`;
    return target
      ? `${first}, khoảng ${target}.`
      : `${first}. ${GOALS_COPY.noBasis}`;
  }
  const first = `FinTrack gợi ý ${DEFAULT_EMERGENCY_MONTHS} tháng chi tiêu trung bình.`;
  return target
    ? `${first} Với mức chi ${money(average!)}/tháng của bạn là ${target}.`
    : `${first} ${GOALS_COPY.noBasis}`;
}

/** "03/12" of a day. */
function dayMonth(day: string): string {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

/** A transfer among those of every goal: which goal, and from or to where. */
export function listTransfer(
  transfer: Pick<GoalTransfer, 'kind'>,
  goal: string,
  wallet: string | undefined,
  day: string,
): { title: string; line: string } {
  const out = transfer.kind === 'withdraw';
  return {
    title: out ? `Rút từ ${goal}` : `Góp vào ${goal}`,
    line: [
      out ? null : TRANSFER_LABELS[transfer.kind],
      wallet && `${out ? 'về' : 'từ'} ${wallet}`,
      dayMonth(day),
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** A transfer among those of one goal: what it was, and from or to where. */
export function goalTransfer(
  transfer: Pick<GoalTransfer, 'kind'>,
  wallet: string | undefined,
  day: string,
): { title: string; line: string } {
  const out = transfer.kind === 'withdraw';
  return {
    title:
      transfer.kind === 'auto'
        ? `Tự góp tháng ${Number(day.slice(5, 7))}`
        : TRANSFER_LABELS[transfer.kind],
    line: [wallet && `${out ? 'về' : 'từ'} ${wallet}`, dayMonth(day)]
      .filter(Boolean)
      .join(' · '),
  };
}

/** What is left to reach a goal that is behind, and by when. */
function shortfall(goal: Goal, today: string): string | null {
  return monthsBetween(monthOf(today), goal.deadline!) > 0
    ? null
    : `Còn thiếu ${money(goal.target! - goal.saved)}, hạn ${monthText(goal.deadline!)}.`;
}

/** The sentence of the suggestion on the list. */
export function suggestionText(goal: Goal, today: string): string {
  const late = shortfall(goal, today);
  if (late) return late;
  const now = goal.auto?.enabled
    ? `Đang tự góp ${money(goal.auto.amount)}/tháng`
    : 'Chưa bật tự góp';
  return `${now}, cần ${money(goal.neededPerMonth!)}/tháng để đủ ${money(goal.target!)} vào ${monthText(goal.deadline!)}.`;
}

/** Whether moving the deadline helps: the auto amount gets there later. */
export function canPostpone(goal: Goal): boolean {
  return (
    goal.auto?.enabled === true &&
    goal.projectedMonth !== null &&
    goal.projectedMonth > goal.deadline!
  );
}

/** What the callout of a goal behind says. */
export function behindText(goal: Goal, today: string): string {
  const late = shortfall(goal, today);
  if (late) return late;
  const needed = `${money(goal.neededPerMonth!)}/tháng`;
  if (!goal.auto?.enabled)
    return `Chưa bật tự góp. Cần góp ${needed} để kịp hạn.`;
  const later = canPostpone(goal)
    ? ` hoặc lùi hạn sang ${monthText(goal.projectedMonth!)}`
    : '';
  return `Đang tự góp ${money(goal.auto.amount)}/tháng. Tăng lên ${needed}${later}.`;
}
