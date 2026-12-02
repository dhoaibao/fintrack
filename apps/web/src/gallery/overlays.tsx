import {
  AmountText,
  Button,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  DialogTrigger,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '@fintrack/ui';
import { ChevronRight, Trash2, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Sample, Section } from './section.js';

// F02 tab labels (C-Controls.dc.html:202) and the top bar's (C-Shell.dc.html:266).
const F02_TABS = ['Tổng quan', 'Giao dịch', 'Ngân sách', 'Mục tiêu'];
const SHELL_TABS = [...F02_TABS, 'Nợ'];

// C-Feedback.dc.html:168.
const SHEET_FIELDS = [
  ['Danh mục', 'Ăn uống › Nhà hàng'],
  ['Ví', 'Tiền mặt'],
  ['Ngày', 'Hôm nay, 19:05'],
] as const;

export function Overlays() {
  return (
    <>
      <Section title="Tabs">
        <Sample id="tabs-f02">
          <TabsSample labels={F02_TABS} name="Tab chính" />
        </Sample>
        {/* On the app background, as the top bar is. */}
        <Sample id="tabs-card" className="rounded-lg bg-ink-bg p-3">
          <TabsSample labels={SHELL_TABS} name="Điều hướng" tone="card" />
        </Sample>
      </Section>
      <Section title="Toast">
        <Toasts />
      </Section>
      <Section title="Hộp thoại và sheet">
        <div className="flex flex-wrap gap-2">
          <Sample id="dialog-trigger">
            <ConfirmDialog />
          </Sample>
          <Sample id="sheet-trigger">
            <EditSheet />
          </Sample>
        </div>
      </Section>
    </>
  );
}

function TabsSample({
  labels,
  name,
  tone,
}: {
  labels: string[];
  name: string;
  tone?: 'card';
}) {
  return (
    <Tabs defaultValue={labels[0]} className="flex flex-col gap-3">
      <TabsList tone={tone} aria-label={name}>
        {labels.map((label) => (
          <TabsTrigger key={label} value={label}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {labels.map((label) => (
        <TabsContent key={label} value={label} className="text-body-sm">
          Đang xem: {label}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Toasts() {
  const { toast } = useToast();
  const [undone, setUndone] = useState(0);
  const undo = () => setUndone((count) => count + 1);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Sample id="toast-f05">
        {/* The three toasts of F05 (C-Feedback.dc.html:152-154). */}
        <Button
          variant="dark"
          onClick={() => {
            toast({
              title: 'Đã xóa 4 giao dịch',
              description: 'Ngân sách tháng 11 đã cập nhật',
              undo,
            });
            toast({
              tone: 'ai',
              title: 'Đang phân tích bằng AI…',
              description: 'Thường mất 1–2 giây',
            });
            toast({
              tone: 'error',
              title: 'Không kết nối được Claude',
              description: 'Đã chuyển sang Gemini Flash',
              action: { label: 'Thử lại', onClick: () => {} },
            });
          }}
        >
          Ba toast F05
        </Button>
      </Sample>
      <Sample id="toast-pill">
        {/* C-Feedback.dc.html:43. */}
        <Button
          variant="secondary"
          onClick={() => {
            toast({ tone: 'compact', title: 'Đã sao chép số tài khoản' });
          }}
        >
          Toast gọn
        </Button>
      </Sample>
      <Sample id="toast-saved">
        {/* The mobile toast of S-QuickAdd-Mobile.dc.html:88-91. */}
        <Button
          variant="secondary"
          onClick={() => {
            toast({
              title: 'Đã lưu 3 giao dịch',
              description: 'Lọ Hưởng thụ còn 205.000 ₫',
              undo,
            });
          }}
        >
          Toast đã lưu
        </Button>
      </Sample>
      <Sample id="toast-undo-count" className="text-small text-ink-500">
        Đã hoàn tác {undone} lần
      </Sample>
    </div>
  );
}

// F05 confirm dialog: C-Feedback.dc.html:76-83.
function ConfirmDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger">Mở hộp xác nhận</Button>
      </DialogTrigger>
      <DialogContent alert data-gallery="dialog-confirm">
        <DialogIcon>
          <Trash2 />
        </DialogIcon>
        <DialogTitle>Xóa 2 giao dịch?</DialogTitle>
        <DialogDescription>
          157.000 ₫ sẽ được hoàn lại vào ngân sách tháng 11. Bạn có 8 giây để
          hoàn tác.
        </DialogDescription>
        <DialogActions>
          <DialogClose asChild>
            <Button variant="danger-solid">Xóa giao dịch</Button>
          </DialogClose>
          <DialogCancel asChild>
            <Button variant="secondary">Hủy</Button>
          </DialogCancel>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

// F05 edit sheet: C-Feedback.dc.html:91-111.
function EditSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="soft">Mở sheet sửa</Button>
      </SheetTrigger>
      <SheetContent data-gallery="sheet-edit">
        <SheetHeader>
          <SheetTitle>Sửa giao dịch</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col items-center gap-2 py-2">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <Utensils aria-hidden="true" className="size-6" />
          </span>
          {/* Line height 46px: C-Feedback.dc.html:99. */}
          <AmountText
            amount={105_000n}
            kind="expense"
            size={40}
            className="leading-[46px]"
          />
          <SheetDescription>Lẩu với team · phần của tôi</SheetDescription>
        </div>
        <dl className="rounded-lg bg-ink-50 px-4 py-1">
          {SHEET_FIELDS.map(([name, value]) => (
            // The divider adds to the 48px, as on the canvas
            // (C-Feedback.dc.html:104).
            <div
              key={name}
              className="box-content flex h-12 items-center justify-between border-ink-bg text-body-sm not-first:border-t-2"
            >
              <dt className="text-ink-500">{name}</dt>
              <dd className="flex items-center gap-1.5 font-semibold">
                {value}
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 text-ink-400"
                  strokeWidth={2.4}
                />
              </dd>
            </div>
          ))}
        </dl>
        <SheetClose asChild>
          <Button className="h-13 shrink-0 text-legacy-body font-bold">
            Lưu thay đổi
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
