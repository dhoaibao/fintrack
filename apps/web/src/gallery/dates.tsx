// Samples of the redesign: its date, month, and time pickers and the filter of a
// list (ADR-045). The names, figures, and marked days are sample data of this
// page alone.
import {
  AppliedFilters,
  Checkbox,
  DatePicker,
  DateRangePicker,
  FilterAmountRange,
  FilterChips,
  FilterOption,
  FilterPopover,
  FilterSection,
  MonthPicker,
  TimePicker,
  type AmountRange,
  type DayMark,
} from '@fintrack/ui';
import { Car, Coffee, ShoppingBag, Utensils } from 'lucide-react';
import { useState } from 'react';
import { getTodayIsoDate } from '../lib/date.js';
import { Panel } from './controls.js';
import { Sample } from './section.js';

const ZONE = 'Asia/Ho_Chi_Minh';

const timeNow = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());

const CATEGORIES = [
  ['food', 'Ăn uống', 18, Utensils, 'bg-tint-peach-bg text-tint-peach-fg'],
  ['coffee', 'Cà phê', 9, Coffee, 'bg-tint-amber-bg text-tint-amber-fg'],
  ['move', 'Di chuyển', 7, Car, 'bg-tint-sky-bg text-tint-sky-fg'],
  ['shop', 'Mua sắm', 4, ShoppingBag, 'bg-tint-pink-bg text-tint-pink-fg'],
] as const;

const WALLETS = [
  { value: 'bank', label: 'Techcombank' },
  { value: 'momo', label: 'MoMo' },
  { value: 'cash', label: 'Tiền mặt' },
];

const NO_AMOUNT: AmountRange = { min: null, max: null };

function Filters() {
  const [categories, setCategories] = useState<string[]>(['food', 'coffee']);
  const [wallets, setWallets] = useState<string[]>(['bank', 'momo']);
  const [amount, setAmount] = useState<AmountRange>({
    min: 50_000n,
    max: null,
  });

  const names = (
    options: readonly { value: string; label: string }[],
    chosen: string[],
  ) =>
    options
      .filter((option) => chosen.includes(option.value))
      .map((option) => option.label)
      .join(', ');

  function clear() {
    setCategories([]);
    setWallets([]);
    setAmount(NO_AMOUNT);
  }

  const applied = [
    categories.length > 0 && {
      key: 'categories',
      label: names(
        CATEGORIES.map(([value, label]) => ({ value, label })),
        categories,
      ),
      onRemove: () => setCategories([]),
    },
    wallets.length > 0 && {
      key: 'wallets',
      label: names(WALLETS, wallets),
      onRemove: () => setWallets([]),
    },
    (amount.min !== null || amount.max !== null) && {
      key: 'amount',
      label: [
        amount.min === null ? '' : `Từ ${amount.min.toLocaleString('vi-VN')} ₫`,
        amount.max === null
          ? ''
          : `Tối đa ${amount.max.toLocaleString('vi-VN')} ₫`,
      ]
        .filter(Boolean)
        .join(' · '),
      onRemove: () => setAmount(NO_AMOUNT),
    },
  ].filter((filter) => filter !== false);

  return (
    <Sample id="redesign-filter" className="flex flex-col items-start gap-3">
      <FilterPopover
        count={applied.length}
        applyLabel="Áp dụng · 27 giao dịch"
        onApply={() => {}}
        onClear={clear}
      >
        <FilterSection
          heading="Danh mục"
          more={{ label: 'Xem thêm 6 danh mục', onClick: () => {} }}
        >
          {CATEGORIES.map(([value, label, count, Icon, tint]) => (
            <FilterOption
              key={value}
              count={count}
              checked={categories.includes(value)}
              onCheckedChange={(checked) =>
                setCategories(
                  checked
                    ? [...categories, value]
                    : categories.filter((item) => item !== value),
                )
              }
              leading={
                <span
                  aria-hidden="true"
                  className={`flex size-6 flex-none items-center justify-center rounded-icon ${tint}`}
                >
                  <Icon className="size-[17px]" />
                </span>
              }
            >
              {label}
            </FilterOption>
          ))}
        </FilterSection>
        <FilterSection heading="Ví">
          <FilterChips
            allLabel="Tất cả"
            options={WALLETS}
            value={wallets}
            onValueChange={setWallets}
          />
        </FilterSection>
        <FilterSection heading="Số tiền">
          <FilterAmountRange value={amount} onValueChange={setAmount} />
        </FilterSection>
      </FilterPopover>
      <AppliedFilters filters={applied} onClearAll={clear} />
    </Sample>
  );
}

export function Dates() {
  const today = getTodayIsoDate(ZONE);
  const month = today.slice(0, 7);
  const marks: DayMark[] = [
    { date: `${month}-19`, kind: 'debt' },
    { date: `${month}-25`, kind: 'recurring' },
  ];

  return (
    <>
      <Panel title="Ngày, tháng, giờ">
        <div className="grid items-start gap-5 md:grid-cols-3">
          <Sample id="redesign-date">
            <DatePicker
              label="Ngày"
              today={today}
              defaultValue={today}
              marks={marks}
            />
          </Sample>
          <Sample id="redesign-date-range">
            <DateRangePicker
              label="Khoảng ngày"
              today={today}
              defaultValue={{ from: `${month}-01`, to: today }}
            />
          </Sample>
          <Sample id="redesign-time">
            <TimePicker label="Giờ" now={timeNow()} defaultValue="12:30" />
          </Sample>
          <Sample id="redesign-month">
            <MonthPicker
              label="Kỳ ngân sách"
              today={today}
              note="Kỳ ngân sách bắt đầu ngày 1"
            />
          </Sample>
          <Sample id="redesign-date-error">
            <DatePicker label="Hạn trả" today={today} error="Chọn một ngày" />
          </Sample>
          <Sample id="redesign-date-disabled">
            <DatePicker label="Ngày khóa" today={today} disabled />
          </Sample>
        </div>
      </Panel>
      <Panel title="Bộ lọc">
        <Sample id="redesign-checkbox" className="flex gap-5 text-body">
          <label className="flex items-center gap-2 max-md:min-h-11">
            <Checkbox defaultChecked /> Đã chọn
          </label>
          <label className="flex items-center gap-2 max-md:min-h-11">
            <Checkbox /> Chưa chọn
          </label>
          <label className="flex items-center gap-2 max-md:min-h-11">
            <Checkbox disabled /> Đã khóa
          </label>
        </Sample>
        <Filters />
      </Panel>
    </>
  );
}
