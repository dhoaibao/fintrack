/** Every string of S05, and the words built from the figures. */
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
  type Language,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';
import { formatMonthChipLabel } from '../lib/date.js';

export const GOALS_COPY = defineCopy(
  {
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
    noFundText:
      'Quỹ khẩn cấp cho biết bạn sống được mấy tháng nếu mất thu nhập.',
    noBasis: 'Cần ít nhất một tháng chi tiêu trọn vẹn để tính số tháng.',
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
  },
  {
    title: 'Goals & funds',
    phoneTitle: 'Goals',
    loading: 'Loading goals',
    loadError: "Couldn't load goals. Please try again.",
    retry: 'Try again',
    emptyTitle: 'No goals yet',
    emptyOwner:
      'The emergency fund and goals show how much to set aside each month.',
    emptyMember: 'The owner has not created any goals yet.',
    noFund: 'No emergency fund yet',
    noFundText:
      'An emergency fund shows how many months you could live without income.',
    noBasis: 'At least one full month of spending is needed to count months.',
    noGoals: 'No goals with a deadline yet.',
    goalsLabel: 'Goals with a deadline',
    totalSaved: 'Total set aside',
    autoMonthly: 'Auto-contribution per month',
    deadline: 'Due',
    neededRow: 'Needed per month',
    noAuto: 'No auto-contribution set',
    recentTitle: 'Recent contributions',
    noRecent: 'No contributions yet.',
    detailAuto: 'Auto-contribution',
    detailFrom: 'Taken from',
    detailNeeded: 'Needed to be on time',
    detailAverage: 'Average spending',
    off: 'Off',
    notFound: 'This goal was not found.',
    backToList: 'Back to the goal list',
    back: 'Back to goals',
    planLabel: 'Plan',
    planBudget: 'Budget',
    planGoals: 'Goals',
    planDebts: 'Debts',
  },
);

export const STATUS_LABELS = defineCopy(
  {
    reached: 'Đã đạt',
    on_track: 'Đúng hạn',
    behind: 'Cần góp thêm',
  } satisfies Record<GoalStatus, string>,
  {
    reached: 'Reached',
    on_track: 'On track',
    behind: 'Needs more',
  },
);

const monthsEn = (count: number) =>
  `${count} ${count === 1 ? 'month' : 'months'}`;
const goalsEn = (count: number) => `${count} ${count === 1 ? 'goal' : 'goals'}`;

/** The sentences that the helpers below put figures into. */
const WORDS = defineCopy(
  {
    million: ' tr',
    fundFirst: 'Quỹ khẩn cấp luôn ở đầu.',
    onDay: (day: number) => `vào ngày ${day} hằng tháng`,
    onChosenDay: 'vào ngày đã chọn mỗi tháng',
    othersAuto: (when: string) => `Các mục tiêu khác tự góp ${when}.`,
    fund: 'Quỹ khẩn cấp',
    runway: (tenths: number) => `đủ sống ${tenthsText(tenths)} tháng`,
    runwayOf: (tenths: number, months: number) =>
      `đủ sống ${tenthsText(tenths)} / ${months} tháng`,
    full: (months: number) => `Đã đủ ${months} tháng`,
    fullOn: (months: number, month: string) =>
      `Đủ ${months} tháng vào ${month}`,
    late: (name: string, months: number) => `${name} đang chậm ${months} tháng`,
    needsMore: (name: string) => `${name} cần góp thêm`,
    basis: (target: string, months: number, average: string) =>
      `Mục tiêu ${target} = ${months} tháng chi tiêu trung bình ${average}`,
    savedGoals: (count: number) => `${count} mục tiêu`,
    plusFund: (goals: string) => `${goals} + quỹ khẩn cấp`,
    autoCount: (count: number) => `${count} mục tiêu đang tự góp`,
    offerPhone: (months: number) =>
      `Nên bắt đầu với quỹ khẩn cấp: ${months} tháng chi tiêu`,
    about: (first: string, target: string) => `${first}, khoảng ${target}.`,
    offer: (months: number) =>
      `FinTrack gợi ý ${months} tháng chi tiêu trung bình.`,
    atYourSpending: (average: string, target: string) =>
      `Với mức chi ${average}/tháng của bạn là ${target}.`,
    takenFrom: (goal: string) => `Rút từ ${goal}`,
    putInto: (goal: string) => `Góp vào ${goal}`,
    toWallet: (wallet: string) => `về ${wallet}`,
    fromWallet: (wallet: string) => `từ ${wallet}`,
    autoOfMonth: (month: string) => `Tự góp ${month.toLowerCase()}`,
    shortfall: (amount: string, month: string) =>
      `Còn thiếu ${amount}, hạn ${month}.`,
    contributing: (amount: string) => `Đang tự góp ${amount}/tháng`,
    autoOff: 'Chưa bật tự góp',
    toReach: (needed: string, target: string, month: string) =>
      `cần ${needed}/tháng để đủ ${target} vào ${month}.`,
    turnOn: (needed: string) => `Cần góp ${needed}/tháng để kịp hạn.`,
    raiseTo: (needed: string) => `Tăng lên ${needed}/tháng`,
    orPostpone: (month: string) => `hoặc lùi hạn sang ${month}`,
  },
  {
    million: 'm',
    fundFirst: 'The emergency fund always comes first.',
    onDay: (day) => `on day ${day} of each month`,
    onChosenDay: 'on the chosen day each month',
    othersAuto: (when) => `Other goals auto-contribute ${when}.`,
    fund: 'Emergency fund',
    runway: (tenths) =>
      `covers ${tenthsText(tenths)} ${tenths === 10 ? 'month' : 'months'}`,
    runwayOf: (tenths, months) =>
      `covers ${tenthsText(tenths)} / ${monthsEn(months)}`,
    full: (months) => `${monthsEn(months)} covered`,
    fullOn: (months, month) => `${monthsEn(months)} covered by ${month}`,
    late: (name, months) => `${name} is ${monthsEn(months)} behind`,
    needsMore: (name) => `${name} needs more`,
    basis: (target, months, average) =>
      `Target ${target} = ${monthsEn(months)} of average spending ${average}`,
    savedGoals: (count) => goalsEn(count),
    plusFund: (goals) => `${goals} + emergency fund`,
    autoCount: (count) => `${goalsEn(count)} auto-contributing`,
    offerPhone: (months) =>
      `Start with an emergency fund: ${monthsEn(months)} of spending`,
    about: (first, target) => `${first}, about ${target}.`,
    offer: (months) =>
      `FinTrack suggests ${monthsEn(months)} of average spending.`,
    atYourSpending: (average, target) =>
      `At your ${average}/month, that is ${target}.`,
    takenFrom: (goal) => `Withdrawn from ${goal}`,
    putInto: (goal) => `Added to ${goal}`,
    toWallet: (wallet) => `to ${wallet}`,
    fromWallet: (wallet) => `from ${wallet}`,
    autoOfMonth: (month) => `${month} auto-contribution`,
    shortfall: (amount, month) => `${amount} short, due ${month}.`,
    contributing: (amount) => `Auto-contributing ${amount}/month`,
    autoOff: 'Auto-contribution is off',
    toReach: (needed, target, month) =>
      `but ${needed}/month is needed to reach ${target} by ${month}.`,
    turnOn: (needed) => `Add ${needed}/month to be on time.`,
    raiseTo: (needed) => `Raise it to ${needed}/month`,
    orPostpone: (month) => `or move the deadline to ${month}`,
  },
);

/** "8.500.000 ₫". */
export function money(amount: bigint): string {
  return `${formatVnd(amount)} ₫`;
}

/**
 * "15 tr" for a target beside a saved amount, and the full figure when millions
 * with two decimals would not say it exactly.
 */
export function shortMoney(amount: bigint, language: Language = 'vi'): string {
  if (amount < 1_000_000n || amount % 10_000n !== 0n) return money(amount);
  const hundredths = ((amount % 1_000_000n) / 10_000n)
    .toString()
    .padStart(2, '0')
    .replace(/0+$/, '');
  const whole = formatVnd(amount / 1_000_000n);
  return `${whole}${hundredths && `,${hundredths}`}${WORDS[language].million}`;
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
export function subtitle(
  goals: readonly Goal[],
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  const days = new Set(
    goals.flatMap((goal) => (goal.auto?.enabled ? [goal.auto.day] : [])),
  );
  if (days.size === 0) return words.fundFirst;
  const when = days.size === 1 ? words.onDay([...days][0]!) : words.onChosenDay;
  return `${words.fundFirst} ${words.othersAuto(when)}`;
}

export function fundHeading(fund: Goal, language: Language = 'vi'): string {
  const words = WORDS[language];
  return fund.runwayTenths === null
    ? words.fund
    : `${words.fund} · ${words.runway(fund.runwayTenths)}`;
}

/** The badge of the fund: when it will be full, if that can be told. */
export function fundProjection(
  fund: Goal,
  language: Language = 'vi',
): string | null {
  const words = WORDS[language];
  if (fund.target === null) return null;
  if (fund.saved >= fund.target) return words.full(fund.months!);
  return fund.projectedMonth === null
    ? null
    : words.fullOn(fund.months!, monthText(fund.projectedMonth));
}

export const TRANSFER_LABELS = defineCopy(
  {
    auto: 'Tự góp',
    manual: 'Góp tay',
    withdraw: 'Rút ra',
  } satisfies Record<GoalTransferKind, string>,
  {
    auto: 'Auto-contribution',
    manual: 'Manual contribution',
    withdraw: 'Withdrawal',
  },
);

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
  language: Language = 'vi',
): Suggestion | null {
  const words = WORDS[language];
  const [goal] = goals
    .filter((each) => each.status === 'behind')
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  if (!goal) return null;

  return {
    goal,
    title:
      goal.monthsLate !== null && goal.monthsLate > 0
        ? words.late(goal.name, goal.monthsLate)
        : words.needsMore(goal.name),
    text: suggestionText(goal, today, language),
  };
}

// The words of S05 as redesigned (ADR-052). The helpers above also feed the
// overview and the debts, which keep their own wording.

export const GOALS_PAGE = defineCopy(
  {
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
    autoLine: (amount: string, day: number) => `Tự góp ${amount} · ngày ${day}`,
    autoFor: (goal: string) => `Tự góp cho ${goal}`,
    // One goal.
    runway: (tenths: number) => `Đủ sống ${tenthsText(tenths)} tháng`,
    behindBy: (amount: string) => `Cần góp thêm ${amount}`,
    ofFund: (target: string, months: number) =>
      `trên ${target} · ${months} tháng chi tiêu`,
    ofGoal: (target: string, month: string) => `trên ${target} · hạn ${month}`,
    autoRow: (amount: string, day: number) => `${amount} · ngày ${day}`,
    perMonth: (amount: string) => `${amount}/tháng`,
    // The ring and the bar, which say their figures aloud.
    noProgress: 'Chưa tính được tiến độ',
    reachedPercent: (percent: number) => `Đạt ${percent}%`,
    runwayBar: (months: number) => `Số tháng đủ sống trên ${months} tháng`,
    noRunway: 'Chưa tính được',
  },
  {
    loadingText: 'Loading…',
    search: 'Search',
    emptyLine: 'No goals yet',
    offerTitle: 'Start with an emergency fund',
    createOther: 'Create another goal',
    fund: 'Emergency fund',
    sinking: 'Goal with a deadline',
    heldAt: 'Money held in',
    behindTitle: 'Add more to be on time',
    walletsError: "Couldn't load wallets.",
    edit: 'Edit',
    autoLine: (amount, day) => `Auto ${amount} · day ${day}`,
    autoFor: (goal) => `Auto-contribution for ${goal}`,
    runway: (tenths) =>
      `Covers ${tenthsText(tenths)} ${tenths === 10 ? 'month' : 'months'}`,
    behindBy: (amount) => `Needs ${amount} more`,
    ofFund: (target, months) =>
      `of ${target} · ${monthsEn(months)} of spending`,
    ofGoal: (target, month) => `of ${target} · due ${month}`,
    autoRow: (amount, day) => `${amount} · day ${day}`,
    perMonth: (amount) => `${amount}/month`,
    noProgress: 'Progress cannot be counted yet',
    reachedPercent: (percent) => `${percent}% reached`,
    runwayBar: (months) => `Months covered out of ${months}`,
    noRunway: 'Not counted yet',
  },
);

/** "Quỹ khẩn cấp · đủ sống 4,2 / 6 tháng". */
export function fundCardHeading(fund: Goal, language: Language = 'vi'): string {
  const words = WORDS[language];
  return fund.runwayTenths === null
    ? words.fund
    : `${words.fund} · ${words.runwayOf(fund.runwayTenths, fund.months!)}`;
}

export function fundBasisLine(
  fund: Goal,
  average: bigint | null,
  language: Language = 'vi',
): string {
  return average === null || fund.target === null
    ? GOALS_COPY[language].noBasis
    : WORDS[language].basis(money(fund.target), fund.months!, money(average));
}

export function savedNote(view: GoalsView, language: Language = 'vi'): string {
  const words = WORDS[language];
  const goals = words.savedGoals(view.goals.length);
  return view.emergency ? words.plusFund(goals) : goals;
}

export function autoNote(count: number, language: Language = 'vi'): string {
  return WORDS[language].autoCount(count);
}

/** What the offer of a fund says, with the target it would start from. */
export function offerText(
  average: bigint | null,
  phone: boolean,
  language: Language = 'vi',
): string {
  const words = WORDS[language];
  const { noBasis } = GOALS_COPY[language];
  const target =
    average === null
      ? null
      : money(emergencyTarget(average, DEFAULT_EMERGENCY_MONTHS));
  if (phone) {
    const first = words.offerPhone(DEFAULT_EMERGENCY_MONTHS);
    return target ? words.about(first, target) : `${first}. ${noBasis}`;
  }
  const first = words.offer(DEFAULT_EMERGENCY_MONTHS);
  return target
    ? `${first} ${words.atYourSpending(money(average!), target)}`
    : `${first} ${noBasis}`;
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
  language: Language = 'vi',
): { title: string; line: string } {
  const words = WORDS[language];
  const out = transfer.kind === 'withdraw';
  return {
    title: out ? words.takenFrom(goal) : words.putInto(goal),
    line: [
      out ? null : TRANSFER_LABELS[language][transfer.kind],
      wallet && (out ? words.toWallet(wallet) : words.fromWallet(wallet)),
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
  language: Language = 'vi',
): { title: string; line: string } {
  const words = WORDS[language];
  const out = transfer.kind === 'withdraw';
  return {
    title:
      transfer.kind === 'auto'
        ? words.autoOfMonth(formatMonthChipLabel(day.slice(0, 7), language))
        : TRANSFER_LABELS[language][transfer.kind],
    line: [
      wallet && (out ? words.toWallet(wallet) : words.fromWallet(wallet)),
      dayMonth(day),
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** What is left to reach a goal that is behind, and by when. */
function shortfall(
  goal: Goal,
  today: string,
  language: Language,
): string | null {
  return monthsBetween(monthOf(today), goal.deadline!) > 0
    ? null
    : WORDS[language].shortfall(
        money(goal.target! - goal.saved),
        monthText(goal.deadline!),
      );
}

/** The sentence of the suggestion on the list. */
export function suggestionText(
  goal: Goal,
  today: string,
  language: Language = 'vi',
): string {
  const late = shortfall(goal, today, language);
  if (late) return late;
  const words = WORDS[language];
  const now = goal.auto?.enabled
    ? words.contributing(money(goal.auto.amount))
    : words.autoOff;
  return `${now}, ${words.toReach(money(goal.neededPerMonth!), money(goal.target!), monthText(goal.deadline!))}`;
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
export function behindText(
  goal: Goal,
  today: string,
  language: Language = 'vi',
): string {
  const late = shortfall(goal, today, language);
  if (late) return late;
  const words = WORDS[language];
  const needed = money(goal.neededPerMonth!);
  if (!goal.auto?.enabled) return `${words.autoOff}. ${words.turnOn(needed)}`;
  const later = canPostpone(goal)
    ? ` ${words.orPostpone(monthText(goal.projectedMonth!))}`
    : '';
  return `${words.contributing(money(goal.auto.amount))}. ${words.raiseTo(needed)}${later}.`;
}
