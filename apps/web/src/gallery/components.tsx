// Samples of the redesign: the new look of the components that old screens
// already use (ADR-046). The names and figures are sample data of this page
// alone.
import {
  AmountText,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  MoneyInput,
  SegmentedControl,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToastProvider,
  useToast,
} from '@fintrack/ui';
import { Receipt, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Panel } from './controls.js';
import { Sample } from './section.js';

const KINDS = [
  { value: 'expense', label: 'Chi' },
  { value: 'income', label: 'Thu' },
  { value: 'transfer', label: 'Chuyển ví' },
];

function Toasts() {
  const { toast } = useToast();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: 'Đã thêm giao dịch',
            description: 'Ăn trưa · 85.000 ₫',
            undo: () => {},
          })
        }
      >
        Toast hoàn tác
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            tone: 'error',
            title: 'Chưa lưu được',
            description: 'Kiểm tra kết nối rồi thử lại.',
            action: { label: 'Thử lại', onClick: () => {} },
          })
        }
      >
        Toast lỗi
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast({ tone: 'compact', title: 'Đã sao chép số tài khoản' })
        }
      >
        Toast gọn
      </Button>
    </div>
  );
}

export function Components() {
  const [amount, setAmount] = useState<bigint | null>(85_000n);
  const [automatic, setAutomatic] = useState(true);

  return (
    <>
      <Panel title="Chuyển và chọn">
        <Sample id="redesign-tabs">
          <Tabs defaultValue="goals">
            <TabsList aria-label="Phần">
              <TabsTrigger value="goals">Mục tiêu</TabsTrigger>
              <TabsTrigger value="funds">Quỹ</TabsTrigger>
            </TabsList>
            <TabsContent value="goals" className="pt-2 text-small">
              Các mục tiêu đang theo
            </TabsContent>
            <TabsContent value="funds" className="pt-2 text-small">
              Các quỹ định kỳ
            </TabsContent>
          </Tabs>
        </Sample>
        <Sample
          id="redesign-segmented"
          className="flex max-w-90 flex-col gap-4"
        >
          <SegmentedControl
            label="Loại giao dịch"
            options={KINDS}
            defaultValue="expense"
            size="md"
            stretch
          />
          <SegmentedControl
            label="Khoảng"
            options={[
              { value: '6', label: '6T' },
              { value: '12', label: '1N' },
            ]}
            defaultValue="6"
            className="self-start"
          />
        </Sample>
        <Sample id="redesign-chip-count" className="flex flex-wrap gap-2">
          <Chip selected count={27}>
            Tất cả
          </Chip>
          <Chip count={18}>Ăn uống</Chip>
        </Sample>
        <Sample id="redesign-switch" className="flex flex-wrap gap-5">
          <Switch checked={automatic} onChange={setAutomatic}>
            Tự động ghi
          </Switch>
          <Switch checked={false} onChange={() => {}} label="Đang tắt" />
          <Switch checked onChange={() => {}} disabled>
            Đã khóa
          </Switch>
        </Sample>
      </Panel>
      <Panel title="Thẻ, hộp thoại và thông báo">
        <Sample id="redesign-card" className="grid gap-4 md:grid-cols-2">
          <Card>
            <h3 className="text-card-title">Ví Techcombank</h3>
            <p className="text-small text-text-muted">Tài khoản chính</p>
          </Card>
          <Sample id="redesign-amount" className="flex flex-col gap-2">
            <AmountText amount={186_400_000n} size={36} />
            <AmountText amount={32_000_000n} kind="income" size={24} />
            <AmountText amount={105_000n} kind="expense" size={15} />
          </Sample>
        </Sample>
        <Sample id="redesign-money" className="max-w-100">
          <MoneyInput
            label="Số tiền"
            value={amount}
            onValueChange={setAmount}
          />
        </Sample>
        <Sample id="redesign-dialog" className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="danger">Xóa mục tiêu</Button>
            </DialogTrigger>
            <DialogContent alert>
              <DialogIcon>
                <Trash2 aria-hidden="true" />
              </DialogIcon>
              <DialogTitle>Xóa mục tiêu “Du lịch Đà Lạt”?</DialogTitle>
              <DialogDescription>
                Ví và các giao dịch đã ghi vẫn giữ nguyên.
              </DialogDescription>
              <DialogActions>
                <DialogCancel asChild>
                  <Button variant="secondary">Huỷ</Button>
                </DialogCancel>
                <DialogCancel asChild>
                  <Button variant="danger-solid">Xóa mục tiêu</Button>
                </DialogCancel>
              </DialogActions>
            </DialogContent>
          </Dialog>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Thêm ví</Button>
            </DialogTrigger>
            <DialogContent aria-describedby={undefined}>
              <div className="flex items-center justify-between gap-3">
                <DialogTitle>Thêm ví</DialogTitle>
                <DialogCloseButton />
              </div>
              <DialogIcon tone="neutral">
                <Wallet aria-hidden="true" />
              </DialogIcon>
              <DialogActions divided>
                <DialogCancel asChild>
                  <Button variant="secondary">Huỷ</Button>
                </DialogCancel>
                <DialogCancel asChild>
                  <Button>Lưu ví</Button>
                </DialogCancel>
              </DialogActions>
            </DialogContent>
          </Dialog>
        </Sample>
        <Sample id="redesign-toast">
          <ToastProvider>
            <Toasts />
          </ToastProvider>
        </Sample>
        <Sample id="redesign-empty" className="grid gap-4 md:grid-cols-2">
          <EmptyState
            icon={Receipt}
            title="Chưa có giao dịch nào"
            description="Gõ như nhắn tin, AI tự tách số tiền, danh mục và ví."
            action={{ label: 'Thêm giao dịch', onClick: () => {} }}
          />
          <EmptyState
            size="screen"
            tone="neutral"
            icon={Wallet}
            title="Chưa có mục tiêu nào"
            description="Gõ như nhắn tin, AI tự tách số tiền, danh mục và ví."
            action={{ label: 'Tạo mục tiêu', onClick: () => {} }}
          />
        </Sample>
      </Panel>
    </>
  );
}
