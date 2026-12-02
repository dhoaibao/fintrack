import { Button, Chip, Input, MoneyInput, Skeleton } from '@fintrack/ui';
import { Ellipsis, ListFilter, Plus, Search } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Sample, Section } from './section.js';

const VARIANTS = [
  ['primary', 'Primary'],
  ['dark', 'Dark'],
  ['soft', 'Soft'],
  ['secondary', 'Secondary'],
  ['ghost', 'Ghost'],
  ['danger', 'Danger'],
] as const;

const SIZES = [
  ['sm', 'sm · 36'],
  ['md', 'md · 48'],
  ['lg', 'lg · 56'],
] as const;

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

/** A card of the redesign around its samples. */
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

const REDESIGN_VARIANTS = [
  ['primary', 'Thêm giao dịch'],
  ['secondary', 'Nhập AI'],
  ['ghost', 'Huỷ'],
  ['danger', 'Xóa'],
  ['danger-solid', 'Xác nhận xóa'],
] as const;

const REDESIGN_SIZES = [
  ['sm', 'Nhỏ 34'],
  ['md', 'Vừa 38'],
  ['lg', 'Lớn 44'],
] as const;

/** The new looks of components that screens not yet redesigned also use. */
export function RedesignControls() {
  return (
    <>
      <Panel title="Nút (giao diện mới)">
        <div className="flex flex-wrap gap-3">
          {REDESIGN_VARIANTS.map(([variant, label]) => (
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
          {REDESIGN_SIZES.map(([size, label]) => (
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

      <Panel title="Ô nhập và khung chờ (giao diện mới)">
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
    </>
  );
}

export function Controls() {
  const [selected, setSelected] = useState(['Tất cả']);

  return (
    <>
      <Section title="Nút">
        <p className="text-small text-ink-500">
          Rê chuột, nhấn giữ và dùng phím Tab để xem hover, nhấn và focus.
        </p>
        {VARIANTS.map(([variant, label]) => (
          <div key={variant} className="flex flex-wrap gap-3">
            <Sample id={`button-${variant}`}>
              <Button variant={variant}>{label}</Button>
            </Sample>
            <Sample id={`button-${variant}-disabled`}>
              <Button variant={variant} disabled>
                Vô hiệu
              </Button>
            </Sample>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          {SIZES.map(([size, label]) => (
            <Sample key={size} id={`button-size-${size}`}>
              <Button size={size}>{label}</Button>
            </Sample>
          ))}
          <Sample id="button-loading">
            <Button loading>Đang lưu</Button>
          </Sample>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Sample id="button-icon-lg">
            <Button size="icon-lg" aria-label="Thêm">
              <Plus aria-hidden="true" strokeWidth={2.2} />
            </Button>
          </Sample>
          <Sample id="button-icon">
            <Button size="icon" variant="secondary" aria-label="Tìm">
              <Search aria-hidden="true" strokeWidth={2.2} />
            </Button>
          </Sample>
          <Sample id="button-icon-dark">
            <Button size="icon" variant="dark" aria-label="Bộ lọc">
              <ListFilter aria-hidden="true" strokeWidth={2.2} />
            </Button>
          </Sample>
          <Sample id="button-icon-sm">
            <Button
              size="icon-sm"
              variant="secondary"
              className="text-ink-700"
              aria-label="Thêm tùy chọn"
            >
              <Ellipsis aria-hidden="true" strokeWidth={2.2} />
            </Button>
          </Sample>
        </div>
      </Section>

      <Section title="Ô nhập">
        <div className="grid gap-4 sm:grid-cols-2">
          <Sample id="input-default">
            <Input label="Mặc định" placeholder="Ví dụ: Cà phê sáng" />
          </Sample>
          <Sample id="input-filled">
            <Input label="Đang nhập" defaultValue="Grab về nhà" />
          </Sample>
          <Sample id="input-error">
            <Input
              label="Lỗi"
              defaultValue="35kk"
              error="Không đọc được số tiền. Thử “35k”."
            />
          </Sample>
          <Sample id="input-disabled">
            <Input label="Vô hiệu" defaultValue="Vietcombank" disabled />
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
      </Section>

      <Section title="Chip lọc">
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
      </Section>
    </>
  );
}
