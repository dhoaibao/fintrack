import { useToast } from '@fintrack/ui';
import { useCallback } from 'react';

export function usePendingAddToast() {
  const { toast } = useToast();

  return useCallback(() => {
    toast({
      title: 'Thêm giao dịch thủ công đang được chuẩn bị',
      description:
        'Biểu mẫu thêm giao dịch sẽ mở khóa ngay khi API giao dịch hoàn tất ở bước tiếp theo.',
    });
  }, [toast]);
}
