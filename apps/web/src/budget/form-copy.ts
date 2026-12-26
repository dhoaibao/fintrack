/** The words of the setup of S08 and of the settings of S04. */
import { defineCopy } from '@fintrack/ui';

export const SETUP_COPY = defineCopy(
  {
    startWith: (method: string) => `Bắt đầu với ${method}`,
    recommended: 'Khuyên dùng',
    suits: (who: string) => `Hợp với: ${who}`,
    preview: (method: string) => `Xem trước · ${method}`,
    previewWith: (method: string, amount: string) =>
      `Xem trước · ${method} với ${amount} ₫`,
    editLater: 'Sửa tỉ lệ và hạn mức sau khi bắt đầu.',
    monthly: (share: string) => `${share} · mỗi tháng`,
    envelopes: 'Mỗi phong bì nhận một hạn mức riêng',
    zeroBased: 'Chia từng đồng tới khi còn 0 ₫ chưa phân bổ',
    unassigned: (amount: string) =>
      `${amount} ₫ chưa được phân bổ. Thêm phong bì và hạn mức ở màn ngân sách sau khi bắt đầu.`,
    needIncome:
      'Chưa có thu nhập để chia. Bạn vẫn bắt đầu được và ghi thu nhập sau.',
  },
  {
    startWith: (method) => `Start with ${method}`,
    recommended: 'Recommended',
    suits: (who) => `Suits: ${who}`,
    preview: (method) => `Preview · ${method}`,
    previewWith: (method, amount) => `Preview · ${method} with ${amount} ₫`,
    editLater: 'Edit shares and limits after you start.',
    monthly: (share) => `${share} · monthly`,
    envelopes: 'Each envelope gets its own limit',
    zeroBased: 'Assign every dong until 0 ₫ is left unassigned',
    unassigned: (amount) =>
      `${amount} ₫ is not assigned yet. Add envelopes and limits on the budget screen after you start.`,
    needIncome:
      'No income to split yet. You can still start and record income later.',
  },
);

/** Each setting: its name, and what it does. */
export const PANEL_COPY = defineCopy(
  {
    add: {
      title: 'Thêm hạn mức',
      text: 'Một phong bì mới, đứng riêng hay nằm trong một lọ.',
    },
    shares: {
      title: 'Tỉ lệ 6 lọ',
      text: 'Các lọ phải cộng lại đúng 100%. Sửa xong thì lưu cùng lúc.',
    },
  },
  {
    add: {
      title: 'Add limit',
      text: 'A new envelope, on its own or inside a jar.',
    },
    shares: {
      title: '6 jars shares',
      text: 'The jars must add up to exactly 100%. They are saved together.',
    },
  },
);

export const SETTINGS_COPY = defineCopy(
  {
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
  },
  {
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
  },
);
