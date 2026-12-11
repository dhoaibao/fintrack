import {
  Button,
  Chip,
  Input,
  MoneyInput,
  Skeleton,
  UNREADABLE_AMOUNT,
} from '@fintrack/ui';
import { ListFilter, Plus, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Sample } from './section.js';

// Labels and counts from F02 (C-Controls.dc.html:185).
const FILTERS: [string, number][] = [
  ['Tất cả', 248],
  ['Chi', 201],
  ['Thu', 12],
  ['Chuyển ví', 35],
  ['AI', 96],
  ['Định kỳ', 18],
];

function MoneySample({
  id,
  label,
  start,
  kind,
}: {
  id: string;
  label: string;
  start: bigint | null;
  kind: 'expense' | 'income';
}) {
  const [value, setValue] = useState(start);
  return (
    <Sample id={id}>
      <MoneyInput
        label={label}
        kind={kind}
        value={value}
        onValueChange={setValue}
      />
    </Sample>
  );
}

/** A card around its samples. */
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-h2">{title}</h2>
      <div className="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card">
        {children}
      </div>
    </section>
  );
}

const VARIANTS = [
  ['primary', 'Thêm giao dịch'],
  ['secondary', 'Nhập AI'],
  ['ghost', 'Huỷ'],
  ['danger', 'Xóa'],
  ['danger-solid', 'Xác nhận xóa'],
] as const;

const SIZES = [
  ['sm', 'Nhỏ 34'],
  ['md', 'Vừa 38'],
  ['lg', 'Lớn 44'],
] as const;

export function Controls() {
  const [selected, setSelected] = useState(['Tất cả']);

  return (
    <>
      <Panel title="Nút">
        <div className="flex flex-wrap gap-3">
          {VARIANTS.map(([variant, label]) => (
            <Sample key={variant} id={`new-button-${variant}`}>
              <Button variant={variant}>{label}</Button>
            </Sample>
          ))}
          <Sample id="new-button-disabled">
            <Button disabled>Tắt</Button>
          </Sample>
          <Sample id="new-button-loading">
            <Button loading>Đang lưu</Button>
          </Sample>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {SIZES.map(([size, label]) => (
            <Sample key={size} id={`new-button-size-${size}`}>
              <Button size={size}>{label}</Button>
            </Sample>
          ))}
          <Sample id="new-button-icon">
            <Button size="icon" variant="secondary" aria-label="Tìm">
              <Search aria-hidden="true" />
            </Button>
          </Sample>
          <Sample id="new-button-icon-sm">
            <Button size="icon-sm" variant="secondary" aria-label="Bộ lọc">
              <ListFilter aria-hidden="true" />
            </Button>
          </Sample>
          <Sample id="new-button-icon-lg">
            <Button size="icon-lg" aria-label="Thêm">
              <Plus aria-hidden="true" />
            </Button>
          </Sample>
        </div>
      </Panel>

      <Panel title="Ô nhập và khung chờ">
        <div className="grid gap-4 sm:grid-cols-2">
          <Sample id="new-input-default">
            <Input label="Tên giao dịch" defaultValue="Phở bò Thìn" />
          </Sample>
          <Sample id="new-input-empty">
            <Input label="Ghi chú" placeholder="Ví dụ: 35k" />
          </Sample>
          <Sample id="new-input-error">
            <Input
              label="Số tiền"
              placeholder="Ví dụ: 35k"
              error="Nhập số tiền lớn hơn 0."
            />
          </Sample>
          <Sample id="input-error">
            <Input
              label="Số tiền đang gõ"
              defaultValue="35kk"
              error={UNREADABLE_AMOUNT.vi}
            />
          </Sample>
          <Sample id="new-input-disabled">
            <Input label="Ví" defaultValue="Techcombank" disabled />
          </Sample>
          <Sample id="new-input-suffix">
            <Input label="Sau mỗi" defaultValue="1" suffix="tháng" />
          </Sample>
          <Sample id="new-money-hint">
            <MoneyInput
              label="Số tiền"
              kind="transfer"
              value={1_240_000n}
              onValueChange={() => {}}
              hint="Tối đa 1.240.000 ₫"
            />
          </Sample>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <MoneySample
            id="money-expense"
            label="Ô số tiền"
            start={420_000n}
            kind="expense"
          />
          <MoneySample
            id="money-income"
            label="Khoản thu"
            start={420_000n}
            kind="income"
          />
          <MoneySample
            id="money-empty"
            label="Thử gõ 35k hoặc 35kk"
            start={null}
            kind="expense"
          />
        </div>
        <Sample id="new-skeleton">
          <div
            role="status"
            aria-label="Đang tải"
            className="flex flex-col gap-3"
          >
            <Skeleton shape="line" className="w-2/5" />
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="size-9" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton shape="line" className="w-3/5" />
                  <Skeleton shape="line" className="h-2.5 w-1/3" />
                </div>
                <Skeleton shape="line" className="w-16" />
              </div>
            ))}
          </div>
        </Sample>
      </Panel>

      <Panel title="Chip lọc">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([label, count], index) => (
            <Sample key={label} id={`chip-${index}`}>
              <Chip
                count={count}
                selected={selected.includes(label)}
                onClick={() =>
                  setSelected((current) =>
                    current.includes(label)
                      ? current.filter((item) => item !== label)
                      : [...current, label],
                  )
                }
              >
                {label}
              </Chip>
            </Sample>
          ))}
          <Sample id="chip-plain">
            <Chip>Không đếm</Chip>
          </Sample>
        </div>
      </Panel>
    </>
  );
}
