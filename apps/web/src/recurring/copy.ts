import type {
  RecurrenceFrequency,
  RecurringPauseReason,
  RecurringRuleKind,
} from '@fintrack/shared';
import { defineCopy } from '@fintrack/ui';

/** Every string of the rule screen; ADR-035 words the Vietnamese. */
export const RECURRING_COPY = defineCopy(
  {
    entryLabel: 'Giao dịch định kỳ',
    title: 'Giao dịch định kỳ',
    subtitle: 'Tự ghi các khoản thu, chi lặp lại vào ngày đến hạn.',
    add: 'Thêm lịch định kỳ',
    listLabel: 'Lịch định kỳ',
    loading: 'Đang tải lịch định kỳ',
    loadError: 'Không tải được lịch định kỳ. Vui lòng thử lại.',
    retry: 'Thử lại',
    emptyTitle: 'Chưa có lịch định kỳ',
    emptyText:
      'Thêm lương, tiền nhà, hóa đơn điện hay Netflix để FinTrack tự ghi mỗi kỳ.',
    emptyMember: 'Chủ sở hữu chưa thêm lịch nào.',
    memberNote: 'Chỉ chủ sở hữu thêm, sửa hay xóa được lịch định kỳ.',
    paused: 'Tạm dừng',
    ended: 'Đã kết thúc',
    nextRun: (date: string) => `Lần tới ${date}`,
    count: (rules: number) => `${rules} lịch định kỳ`,
    crumbs: 'Đường dẫn',
    crumbParent: 'Giao dịch',
    filters: 'Lọc theo trạng thái',
    filterAll: 'Tất cả',
    filterActive: 'Đang chạy',
    filterPaused: 'Tạm dừng',
    filterEmpty: 'Không có lịch thuộc nhóm này',
    filterReset: 'Xem tất cả',
    loadingText: 'Đang tải…',
    helpTitle: 'Cách hoạt động',
    help: [
      'Giao dịch được ghi lúc 00:00 ngày đến hạn và sửa riêng được.',
      'Tạm dừng thì những ngày trong lúc dừng được bỏ qua.',
      'Xóa lịch không xóa các giao dịch đã ghi.',
    ],
    helpShort:
      'Giao dịch được ghi lúc 00:00 ngày đến hạn. Xóa lịch không xóa giao dịch đã ghi.',
  },
  {
    entryLabel: 'Recurring transaction',
    title: 'Recurring transactions',
    subtitle: 'Records repeating income and expenses on the day they are due.',
    add: 'Add recurring schedule',
    listLabel: 'Recurring schedules',
    loading: 'Loading recurring schedules',
    loadError: "Couldn't load the recurring schedules. Please try again.",
    retry: 'Try again',
    emptyTitle: 'No recurring schedules yet',
    emptyText:
      'Add your salary, rent, power bill, or Netflix and FinTrack records them every time.',
    emptyMember: 'The owner has not added any schedules yet.',
    memberNote: 'Only the owner can add, edit, or delete recurring schedules.',
    paused: 'Paused',
    ended: 'Ended',
    nextRun: (date: string) => `Next ${date}`,
    count: (rules: number) =>
      `${rules} recurring ${rules === 1 ? 'schedule' : 'schedules'}`,
    crumbs: 'Breadcrumb',
    crumbParent: 'Transactions',
    filters: 'Filter by status',
    filterAll: 'All',
    filterActive: 'Active',
    filterPaused: 'Paused',
    filterEmpty: 'No schedules in this group',
    filterReset: 'Show all',
    loadingText: 'Loading…',
    helpTitle: 'How it works',
    help: [
      'A transaction is recorded at 00:00 on the due day and can be edited on its own.',
      'While a schedule is paused, the days in between are skipped.',
      'Deleting a schedule keeps the transactions already recorded.',
    ],
    helpShort:
      'A transaction is recorded at 00:00 on the due day. Deleting a schedule keeps recorded transactions.',
  },
);

export const PAUSE_REASON_TEXT = defineCopy<
  Record<RecurringPauseReason, string | null>
>(
  {
    owner: null,
    wallet_invalid: 'Ví không còn dùng được. Đổi ví rồi tiếp tục.',
    category_invalid: 'Danh mục không còn phù hợp. Đổi danh mục rồi tiếp tục.',
  },
  {
    owner: null,
    wallet_invalid:
      'The wallet can no longer be used. Change the wallet, then resume.',
    category_invalid:
      'The category no longer fits. Change the category, then resume.',
  },
);

export const FORM_COPY = defineCopy(
  {
    createTitle: 'Thêm lịch định kỳ',
    editTitle: 'Sửa lịch định kỳ',
    description: 'Nhập khoản tiền và lịch lặp lại',
    kindLabel: 'Loại',
    amount: 'Số tiền',
    name: 'Tên giao dịch',
    namePlaceholder: 'Ví dụ: Tiền nhà',
    category: 'Danh mục',
    categoryEmpty: 'Chọn danh mục',
    wallet: 'Ví',
    walletEmpty: 'Chọn ví',
    frequency: 'Lặp lại',
    interval: 'Sau mỗi',
    monthDay: 'Ngày trong tháng',
    monthDayEmpty: 'Chọn ngày',
    monthDayOption: (day: string) => `Ngày ${day}`,
    monthDayLast: 'Ngày cuối tháng',
    startsOn: 'Bắt đầu từ',
    end: 'Kết thúc',
    endNever: 'Không kết thúc',
    endOnDate: 'Vào ngày',
    until: 'Ngày kết thúc',
    note: 'Ghi chú',
    notePlaceholder: 'Không bắt buộc',
    weeklyHint: (weekday: string) =>
      `Lặp vào ${weekday} hằng tuần, theo ngày bắt đầu.`,
    yearlyHint: (day: string) => `Lặp vào ngày ${day} hằng năm.`,
    scheduleWarning:
      'Lịch mới tính từ ngày bắt đầu. Những ngày lịch cũ chưa kịp ghi sẽ bị bỏ qua.',
    resumeHint:
      'Tiếp tục từ hôm nay. Những ngày đã qua khi tạm dừng không được ghi.',
    saveFirst: 'Lưu hoặc hủy thay đổi trước khi tạm dừng hay tiếp tục.',
    cancel: 'Hủy',
    createSubmit: 'Lưu lịch',
    editSubmit: 'Lưu thay đổi',
    pause: 'Tạm dừng',
    resume: 'Tiếp tục',
    remove: 'Xóa lịch',
    removeTitle: (name: string) => `Xóa lịch “${name}”?`,
    removeText:
      'Lịch sẽ không ghi giao dịch mới. Các giao dịch đã ghi vẫn giữ nguyên.',
    removeConfirm: 'Xóa lịch',
    saveError: 'Không lưu được lịch định kỳ. Vui lòng thử lại.',
  },
  {
    createTitle: 'Add recurring schedule',
    editTitle: 'Edit recurring schedule',
    description: 'Enter the amount and how it repeats',
    kindLabel: 'Type',
    amount: 'Amount',
    name: 'Transaction name',
    namePlaceholder: 'For example: Rent',
    category: 'Category',
    categoryEmpty: 'Choose a category',
    wallet: 'Wallet',
    walletEmpty: 'Choose a wallet',
    frequency: 'Repeats',
    interval: 'Every',
    monthDay: 'Day of the month',
    monthDayEmpty: 'Choose a day',
    monthDayOption: (day: string) => `Day ${day}`,
    monthDayLast: 'Last day of the month',
    startsOn: 'Starts on',
    end: 'Ends',
    endNever: 'Never',
    endOnDate: 'On a date',
    until: 'End date',
    note: 'Note',
    notePlaceholder: 'Optional',
    weeklyHint: (weekday: string) =>
      `Repeats every week on ${weekday}, taken from the start date.`,
    yearlyHint: (day: string) => `Repeats every year on ${day}.`,
    scheduleWarning:
      'The new schedule counts from the start date. Days the old schedule has not recorded yet are skipped.',
    resumeHint:
      'Resumes from today. Days that passed while paused are not recorded.',
    saveFirst: 'Save or cancel your changes before pausing or resuming.',
    cancel: 'Cancel',
    createSubmit: 'Save schedule',
    editSubmit: 'Save changes',
    pause: 'Pause',
    resume: 'Resume',
    remove: 'Delete schedule',
    removeTitle: (name: string) => `Delete the schedule “${name}”?`,
    removeText:
      'The schedule records no new transactions. Recorded transactions stay as they are.',
    removeConfirm: 'Delete schedule',
    saveError: "Couldn't save the recurring schedule. Please try again.",
  },
);

export const NOTICES = defineCopy(
  {
    created: 'Đã thêm lịch định kỳ',
    saved: 'Đã lưu thay đổi',
    paused: 'Đã tạm dừng',
    resumed: 'Đã tiếp tục',
    removed: 'Đã xóa lịch định kỳ',
  },
  {
    created: 'Recurring schedule added',
    saved: 'Changes saved',
    paused: 'Paused',
    resumed: 'Resumed',
    removed: 'Recurring schedule deleted',
  },
);

export const FIELD_ERRORS = defineCopy(
  {
    amount: 'Nhập số tiền lớn hơn 0.',
    title: 'Tên giao dịch tối đa 100 ký tự.',
    categoryId: 'Chọn danh mục phù hợp.',
    walletId: 'Chọn ví hợp lệ.',
    interval: 'Nhập số từ 1 đến 365.',
    monthDay: 'Chọn ngày trong tháng.',
    startsOn: 'Ngày bắt đầu phải từ hôm nay trở đi.',
    leapDay: 'Lịch hằng năm không bắt đầu được vào ngày 29/02.',
    untilMissing: 'Chọn ngày kết thúc.',
    untilEarly: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
    note: 'Ghi chú tối đa 500 ký tự.',
  },
  {
    amount: 'Enter an amount greater than 0.',
    title: 'The transaction name can have up to 100 characters.',
    categoryId: 'Choose a matching category.',
    walletId: 'Choose a valid wallet.',
    interval: 'Enter a number from 1 to 365.',
    monthDay: 'Choose a day of the month.',
    startsOn: 'The start date must be today or later.',
    leapDay: 'A yearly schedule cannot start on 29/02.',
    untilMissing: 'Choose an end date.',
    untilEarly: 'The end date must be on or after the start date.',
    note: 'The note can have up to 500 characters.',
  },
);

export const KIND_LABELS = defineCopy<Record<RecurringRuleKind, string>>(
  { expense: 'Chi', income: 'Thu' },
  { expense: 'Expense', income: 'Income' },
);

export const FREQUENCY_LABELS = defineCopy<Record<RecurrenceFrequency, string>>(
  {
    DAILY: 'Hằng ngày',
    WEEKLY: 'Hằng tuần',
    MONTHLY: 'Hằng tháng',
    YEARLY: 'Hằng năm',
  },
  {
    DAILY: 'Daily',
    WEEKLY: 'Weekly',
    MONTHLY: 'Monthly',
    YEARLY: 'Yearly',
  },
);

/** The unit that follows a number of them. */
export const FREQUENCY_UNITS = defineCopy<
  Record<RecurrenceFrequency, (count: number) => string>
>(
  {
    DAILY: () => 'ngày',
    WEEKLY: () => 'tuần',
    MONTHLY: () => 'tháng',
    YEARLY: () => 'năm',
  },
  {
    DAILY: (count) => (count === 1 ? 'day' : 'days'),
    WEEKLY: (count) => (count === 1 ? 'week' : 'weeks'),
    MONTHLY: (count) => (count === 1 ? 'month' : 'months'),
    YEARLY: (count) => (count === 1 ? 'year' : 'years'),
  },
);
