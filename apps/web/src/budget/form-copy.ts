/** The words of the setup of S08 and of the period settings of S04. */
import { defineCopy } from '@fintrack/ui';

export const SETUP_COPY = defineCopy(
  {
    startWith: (method: string) => `Bắt đầu với ${method}`,
    income: 'Thu nhập mỗi tháng',
    fromSalary: (day: string) =>
      `Lấy từ lương ghi nhận ngày ${day}. Sửa nếu thu nhập thay đổi.`,
    noSalary:
      'Chưa có giao dịch lương nào. Nhập thu nhập bạn dùng để lập kế hoạch.',
    amount: 'Số tiền',
    recommended: 'Khuyên dùng',
    suits: (who: string) => `Hợp với: ${who}`,
    preview: (method: string) => `Xem trước · ${method}`,
    previewWith: (method: string, amount: string) =>
      `Xem trước · ${method} với ${amount} ₫`,
    editLater: 'Sửa tỉ lệ và hạn mức sau khi bắt đầu.',
    startDay: 'Ngày bắt đầu kỳ',
    startDaySuffix: 'ngày bắt đầu kỳ',
    monthly: (share: string) => `${share} · mỗi tháng`,
    envelopes: 'Mỗi phong bì nhận một hạn mức riêng',
    zeroBased: 'Chia từng đồng tới khi còn 0 ₫ chưa phân bổ',
    unassigned: (amount: string) =>
      `${amount} ₫ chưa được phân bổ. Thêm phong bì và hạn mức ở màn ngân sách sau khi bắt đầu.`,
    needIncome: 'Nhập thu nhập để xem số tiền cần phân bổ.',
    startDayError:
      'Ngày bắt đầu kỳ phải từ 1 đến 28 để tháng nào cũng có ngày đó.',
  },
  {
    startWith: (method) => `Start with ${method}`,
    income: 'Monthly income',
    fromSalary: (day) =>
      `Taken from the salary recorded on ${day}. Edit it if your income changed.`,
    noSalary: 'No salary transaction yet. Enter the income you plan with.',
    amount: 'Amount',
    recommended: 'Recommended',
    suits: (who) => `Suits: ${who}`,
    preview: (method) => `Preview · ${method}`,
    previewWith: (method, amount) => `Preview · ${method} with ${amount} ₫`,
    editLater: 'Edit shares and limits after you start.',
    startDay: 'Period start day',
    startDaySuffix: 'start day',
    monthly: (share) => `${share} · monthly`,
    envelopes: 'Each envelope gets its own limit',
    zeroBased: 'Assign every dong until 0 ₫ is left unassigned',
    unassigned: (amount) =>
      `${amount} ₫ is not assigned yet. Add envelopes and limits on the budget screen after you start.`,
    needIncome: 'Enter your income to see the amount to assign.',
    startDayError:
      'The period start day must be from 1 to 28, so that every month has it.',
  },
);

/** Each period setting: its name, and what it does. */
export const PANEL_COPY = defineCopy(
  {
    income: {
      title: 'Thu nhập của kỳ',
      text: 'Số tiền mà kế hoạch chia ra. Với 6 lọ và 50/30/20, hạn mức các lọ đổi theo; với Zero-based, số chưa phân bổ đổi theo. Giao dịch thu mới không tự đổi số này. Kỳ đã kết thúc phải được chốt trước khi sửa.',
    },
    'start-day': {
      title: 'Ngày bắt đầu kỳ',
      text: 'Ngày mới áp dụng ngay cho kỳ đang mở. Kỳ đã chốt giữ nguyên, nên khi ngày mới chạm vào kỳ đã chốt, kỳ đang mở vẫn bắt đầu như cũ. Kỳ bị cắt ngắn phải được chốt trước khi sửa kế hoạch.',
    },
    mapping: {
      title: 'Ánh xạ danh mục',
      text: 'Mỗi phương pháp giữ ánh xạ riêng. Đổi ánh xạ chỉ gom lại chi tiêu của kỳ mở. Một phong bì trong lọ cũng nhận được danh mục.',
    },
    add: {
      title: 'Thêm hạn mức',
      text: 'Một phong bì mới, đứng riêng hay nằm trong một lọ.',
    },
    shares: {
      title: 'Tỉ lệ 6 lọ',
      text: 'Các lọ phải cộng lại đúng 100%. Sửa xong thì lưu cùng lúc.',
    },
    close: {
      title: 'Chốt kỳ đã kết thúc',
      text: 'Chốt kỳ sẽ giữ nguyên kế hoạch và số đã chi của kỳ đó. Giao dịch ghi lùi ngày sau đó không làm kỳ đã chốt thay đổi. Kỳ đã kết thúc phải được chốt trước khi đổi phương pháp, hạn mức hay ánh xạ.',
    },
  },
  {
    income: {
      title: 'Period income',
      text: 'The amount the plan divides. With 6 jars and 50/30/20, the jar limits follow it; with Zero-based, the unassigned amount follows it. New income transactions do not change it. A period that has ended must be closed before editing.',
    },
    'start-day': {
      title: 'Period start day',
      text: 'The new day applies to the open period at once. Closed periods stay as they are, so when the new day reaches into a closed period, the open period starts as before. A period that was cut short must be closed before editing the plan.',
    },
    mapping: {
      title: 'Category mapping',
      text: 'Each method keeps its own mapping. Changing it only regroups the spending of the open period. An envelope inside a jar can take categories too.',
    },
    add: {
      title: 'Add limit',
      text: 'A new envelope, on its own or inside a jar.',
    },
    shares: {
      title: '6 jars shares',
      text: 'The jars must add up to exactly 100%. They are saved together.',
    },
    close: {
      title: 'Close the ended period',
      text: 'Closing a period keeps its plan and spent amount as they are. Transactions backdated afterwards do not change a closed period. A period that has ended must be closed before changing the method, limits, or mapping.',
    },
  },
);

export const SETTINGS_COPY = defineCopy(
  {
    saveIncome: 'Lưu thu nhập',
    amount: 'Số tiền',
    saveDay: 'Lưu ngày',
    day: 'Ngày',
    startDayRow: (title: string, day: number) => `${title} · ngày ${day}`,
    add: 'Thêm',
    name: 'Tên',
    limit: 'Hạn mức',
    parent: 'Thuộc lọ',
    parentEmpty: 'Chọn một lọ',
    topLevel: 'Ngoài cùng',
    ratioNote:
      'Phương pháp này đã chia hết thu nhập cho các lọ, nên hạn mức mới nằm trong một lọ.',
    isOther:
      'Đây là “Khác” của lọ này, nơi bù hạn mức cho phong bì vượt kế hoạch',
    saveShares: 'Lưu tỉ lệ',
    total: (share: string) => `Tổng: ${share} / 100%`,
    closePeriod: 'Chốt kỳ',
    dayInPeriod: 'Ngày trong kỳ',
  },
  {
    saveIncome: 'Save income',
    amount: 'Amount',
    saveDay: 'Save day',
    day: 'Day',
    startDayRow: (title, day) => `${title} · day ${day}`,
    add: 'Add',
    name: 'Name',
    limit: 'Limit',
    parent: 'In jar',
    parentEmpty: 'Choose a jar',
    topLevel: 'Top level',
    ratioNote:
      'This method already splits all income among the jars, so a new limit sits inside a jar.',
    isOther:
      "This is the jar's “Other”, which covers envelopes that go over plan",
    saveShares: 'Save shares',
    total: (share) => `Total: ${share} / 100%`,
    closePeriod: 'Close period',
    dayInPeriod: 'A day in the period',
  },
);
