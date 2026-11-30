/** Every Vietnamese string of S05, and the words built from the figures. */
import {
  formatVnd,
  monthOf,
  monthsBetween,
  type Goal,
  type GoalStatus,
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
  switchGoals: 'Mục tiêu & quỹ',
  switchDebts: 'Nợ',
  switchLabel: 'Mục tiêu hay nợ',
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

export function fundPhoneHeading(fund: Goal): string {
  return fund.runwayTenths === null
    ? 'Quỹ khẩn cấp'
    : `Quỹ khẩn cấp · ${tenthsText(fund.runwayTenths)} / ${fund.months} tháng`;
}

export function fundTargetLine(fund: Goal, average: bigint): string {
  return `Mục tiêu ${fund.months} tháng chi tiêu = ${money(fund.target!)} · chi trung bình ${money(average)}/tháng`;
}

/** The badge of the fund: when it will be full, if that can be told. */
export function fundProjection(fund: Goal): string | null {
  if (fund.target === null) return null;
  if (fund.saved >= fund.target) return `Đã đủ ${fund.months} tháng`;
  return fund.projectedMonth === null
    ? null
    : `Đủ ${fund.months} tháng vào ${monthText(fund.projectedMonth)}`;
}

export function autoLine(goal: Goal): string {
  return goal.auto ? `Tự góp ngày ${goal.auto.day}` : GOALS_COPY.noAuto;
}

export const TRANSFER_LABELS: Record<GoalTransferKind, string> = {
  auto: 'Tự góp',
  manual: 'Góp tay',
  withdraw: 'Rút ra',
};

/** "Tự góp · từ Vietcombank · 05/11". */
export function transferLine(
  kind: GoalTransferKind,
  wallet: string | undefined,
  day: string,
): string {
  const [, month, date] = day.split('-');
  const side = kind === 'withdraw' ? 'về' : 'từ';
  return [
    TRANSFER_LABELS[kind],
    wallet && `${side} ${wallet}`,
    `${date}/${month}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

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

  const left = goal.target! - goal.saved;
  const months = monthsBetween(monthOf(today), goal.deadline!);
  const missing =
    months > 0
      ? `Còn thiếu ${money(left)} trong ${months} tháng.`
      : `Còn thiếu ${money(left)}, hạn ${monthText(goal.deadline!)}.`;
  const needed = goal.neededPerMonth!;
  const action = goal.auto?.enabled
    ? `Tăng tự góp từ ${formatVnd(goal.auto.amount)} lên ${money(needed)}?`
    : `Cần góp ${money(needed)} mỗi tháng để kịp hạn.`;
  return {
    goal,
    title:
      goal.monthsLate !== null && goal.monthsLate > 0
        ? `${goal.name} đang chậm ${goal.monthsLate} tháng`
        : `${goal.name} cần góp thêm`,
    text: `${missing} ${action}`,
  };
}
