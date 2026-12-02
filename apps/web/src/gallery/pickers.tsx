// Samples of the redesign: its lists, menus, tooltips, and the sheet of a phone
// (ADR-044). The names and figures are sample data of this page alone.
import {
  BottomSheet,
  Button,
  Combobox,
  Input,
  Menu,
  Select,
  Tooltip,
  type ComboboxItem,
  type SelectOption,
} from '@fintrack/ui';
import {
  CircleHelp,
  Ellipsis,
  Pencil,
  Shapes,
  Sparkle,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import { Panel } from './controls.js';
import { Sample } from './section.js';

const dot = (fill: string) => (
  <span
    aria-hidden="true"
    className={`size-2.5 flex-none rounded-full ${fill}`}
  />
);

const WALLETS: SelectOption[] = [
  {
    value: 'bank',
    label: 'Techcombank',
    leading: dot('bg-wallet-indigo'),
    trailing: '182.400.000 ₫',
  },
  {
    value: 'momo',
    label: 'MoMo',
    leading: dot('bg-wallet-magenta'),
    trailing: '6.250.000 ₫',
  },
  {
    value: 'cash',
    label: 'Tiền mặt',
    leading: dot('bg-wallet-teal'),
    trailing: '3.180.000 ₫',
  },
  {
    value: 'old',
    label: 'Vietcombank',
    description: 'Đã lưu trữ',
    leading: dot('bg-wallet-slate'),
    disabled: true,
  },
];

const tintBox = (tint: string) => (
  <span
    aria-hidden="true"
    className={`flex size-7.5 flex-none items-center justify-center rounded-icon-sm ${tint}`}
  >
    <Utensils className="size-4" />
  </span>
);

const CATEGORIES: SelectOption[] = [
  {
    value: 'food',
    label: 'Ăn uống',
    group: 'Thiết yếu',
    leading: tintBox('bg-tint-peach-bg text-tint-peach-fg'),
  },
  {
    value: 'move',
    label: 'Di chuyển',
    group: 'Thiết yếu',
    leading: tintBox('bg-tint-sky-bg text-tint-sky-fg'),
  },
  {
    value: 'home',
    label: 'Nhà ở',
    group: 'Thiết yếu',
    leading: tintBox('bg-tint-blue-bg text-tint-blue-fg'),
  },
  {
    value: 'coffee',
    label: 'Cà phê',
    group: 'Hưởng thụ',
    leading: tintBox('bg-tint-amber-bg text-tint-amber-fg'),
  },
  {
    value: 'shop',
    label: 'Mua sắm',
    group: 'Hưởng thụ',
    leading: tintBox('bg-tint-pink-bg text-tint-pink-fg'),
  },
];

const PAST: ComboboxItem[] = [
  { value: '1', label: 'Highlands Coffee', description: 'Cà phê · MoMo' },
  { value: '2', label: 'Highlands', description: 'Cà phê · Tiền mặt' },
  { value: '3', label: 'Phở bò Thìn', description: 'Ăn uống · Tiền mặt' },
];

export function Pickers() {
  const [title, setTitle] = useState('');
  const [sheet, setSheet] = useState(false);
  const [headed, setHeaded] = useState(false);

  return (
    <>
      <Panel title="Chọn từ danh sách">
        <div className="grid gap-4 sm:grid-cols-2">
          <Sample id="select-wallet">
            <Select label="Ví" options={WALLETS} defaultValue="cash" />
          </Sample>
          <Sample id="select-category">
            <Select
              label="Danh mục"
              options={CATEGORIES}
              searchable
              searchPlaceholder="Tìm danh mục"
              placeholder="Chọn danh mục"
            />
          </Sample>
          <Sample id="select-error">
            <Select label="Ví nhận" options={WALLETS} error="Chọn một ví." />
          </Sample>
          <Sample id="select-disabled">
            <Select
              label="Ví đã khóa"
              options={WALLETS}
              defaultValue="bank"
              disabled
            />
          </Sample>
          <Sample id="combobox">
            <Combobox
              label="Tên giao dịch"
              value={title}
              onValueChange={setTitle}
              items={PAST}
              heading="Gợi ý từ giao dịch cũ"
              placeholder="Thử gõ “High”"
            />
          </Sample>
        </div>
      </Panel>

      <Panel title="Menu, tooltip và bottom sheet">
        <div className="flex flex-wrap items-center gap-3">
          <Sample id="menu">
            <Menu
              label="Thao tác"
              trigger={
                <Button size="icon" variant="secondary" aria-label="Thao tác">
                  <Ellipsis aria-hidden="true" />
                </Button>
              }
              items={[
                {
                  key: 'edit',
                  label: 'Sửa',
                  icon: <Pencil />,
                  shortcut: 'E',
                  onSelect: () => {},
                },
                {
                  key: 'category',
                  label: 'Đổi danh mục',
                  icon: <Shapes />,
                  onSelect: () => {},
                },
                {
                  key: 'remove',
                  label: 'Xóa giao dịch',
                  icon: <Trash2 />,
                  danger: true,
                  separatorBefore: true,
                  onSelect: () => {},
                },
              ]}
            />
          </Sample>
          <Sample id="tooltip-text">
            <Tooltip
              text="Tỷ lệ tiết kiệm của tháng"
              trigger={
                <Button size="icon" variant="secondary" aria-label="Giải thích">
                  <CircleHelp aria-hidden="true" />
                </Button>
              }
            />
          </Sample>
          <Sample id="tooltip-chart">
            <Tooltip
              title="Tháng 12/2026"
              rows={[
                {
                  label: 'Thu',
                  value: '32.000.000 ₫',
                  swatchClassName: 'bg-success',
                },
                {
                  label: 'Chi',
                  value: '18.400.000 ₫',
                  swatchClassName: 'bg-primary',
                },
              ]}
              note="Còn lại 13.600.000 ₫"
              trigger={<Button variant="secondary">Điểm trên biểu đồ</Button>}
            />
          </Sample>
          <Sample id="bottom-sheet">
            <BottomSheet
              title="Thêm giao dịch"
              open={sheet}
              onOpenChange={setSheet}
              trigger={<Button>Mở bottom sheet</Button>}
              footer={
                <>
                  <Button
                    size="lg"
                    variant="ghost"
                    onClick={() => setSheet(false)}
                  >
                    Huỷ
                  </Button>
                  <Button size="lg" onClick={() => setSheet(false)}>
                    Lưu giao dịch
                  </Button>
                </>
              }
            >
              <div className="flex flex-col gap-4">
                <Input label="Số tiền" defaultValue="35.000" />
                <Select label="Ví" options={WALLETS} defaultValue="momo" />
              </div>
            </BottomSheet>
          </Sample>
          <Sample id="bottom-sheet-head">
            <BottomSheet
              title="Nhập nhanh bằng AI"
              head={{
                icon: (
                  <span
                    aria-hidden="true"
                    className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-primary text-on-primary"
                  >
                    <Sparkle className="size-5" />
                  </span>
                ),
                line: (
                  <span className="text-caption font-medium text-text-muted">
                    Đang dùng bộ quy tắc
                  </span>
                ),
              }}
              ground="bg"
              open={headed}
              onOpenChange={setHeaded}
              trigger={<Button variant="secondary">Mở sheet có đầu vẽ</Button>}
            >
              <Input label="Câu cần nhập" defaultValue="cf 35k" />
            </BottomSheet>
          </Sample>
        </div>
      </Panel>
    </>
  );
}
