import type {
  RecurrenceFrequency,
  RecurringPauseReason,
  RecurringRuleKind,
} from '@fintrack/shared';

/** Every Vietnamese string of the rule screen, as ADR-035 words them. */
export const RECURRING_COPY = {
  entry: 'Định kỳ',
  entryLabel: 'Giao dịch định kỳ',
  title: 'Giao dịch định kỳ',
  subtitle: 'Tự ghi các khoản thu, chi lặp lại vào ngày đến hạn.',
  add: 'Thêm lịch định kỳ',
  back: 'Quay lại giao dịch',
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
} as const;

export const PAUSE_REASON_TEXT: Record<RecurringPauseReason, string | null> = {
  owner: null,
  wallet_invalid: 'Ví không còn dùng được. Đổi ví rồi tiếp tục.',
  category_invalid: 'Danh mục không còn phù hợp. Đổi danh mục rồi tiếp tục.',
};

export const FORM_COPY = {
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
} as const;

export const NOTICES = {
  created: 'Đã thêm lịch định kỳ',
  saved: 'Đã lưu thay đổi',
  paused: 'Đã tạm dừng',
  resumed: 'Đã tiếp tục',
  removed: 'Đã xóa lịch định kỳ',
} as const;

export const FIELD_ERRORS = {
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
} as const;

export const KIND_LABELS: Record<RecurringRuleKind, string> = {
  expense: 'Chi',
  income: 'Thu',
};

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  DAILY: 'Hằng ngày',
  WEEKLY: 'Hằng tuần',
  MONTHLY: 'Hằng tháng',
  YEARLY: 'Hằng năm',
};

export const FREQUENCY_UNITS: Record<RecurrenceFrequency, string> = {
  DAILY: 'ngày',
  WEEKLY: 'tuần',
  MONTHLY: 'tháng',
  YEARLY: 'năm',
};
