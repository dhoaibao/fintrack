import {
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '@fintrack/ui';
import { useState } from 'react';
import { Sample, Section } from './section.js';

// The top bar of F02 (C-Shell.dc.html:266): more tabs than a phone holds.
const TABS = ['Tổng quan', 'Giao dịch', 'Ngân sách', 'Mục tiêu', 'Nợ'];

export function Overlays() {
  return (
    <>
      <Section title="Tabs cuộn ngang">
        <Sample id="tabs-long">
          <Tabs defaultValue={TABS[0]} className="flex flex-col gap-3">
            <TabsList aria-label="Điều hướng">
              {TABS.map((label) => (
                <TabsTrigger key={label} value={label}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            {TABS.map((label) => (
              <TabsContent key={label} value={label} className="text-body">
                Đang xem: {label}
              </TabsContent>
            ))}
          </Tabs>
        </Sample>
      </Section>
      <Section title="Nhiều toast cùng lúc">
        <Toasts />
      </Section>
    </>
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
          variant="secondary"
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
      <Sample id="toast-undo-count" className="text-small text-text-muted">
        Đã hoàn tác {undone} lần
      </Sample>
    </div>
  );
}
