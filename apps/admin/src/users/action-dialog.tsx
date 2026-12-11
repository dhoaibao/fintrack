import {
  Button,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Input,
  useCopy,
  useToast,
} from '@fintrack/ui';
import { ADMIN_DISABLE_REASON_MAX, type AdminUser } from '@fintrack/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  actOnUser,
  API_ERROR_COPY,
  ApiRequestError,
  type UserAction,
} from '../lib/api.js';
import { ACTION_ICONS } from './actions.js';
import { ACTION_COPY, USERS_COPY } from './copy.js';

/** The confirmation of one action (F05). It is open while it is mounted. */
export function ActionDialog({
  action,
  userId,
  onClose,
}: {
  action: UserAction;
  userId: AdminUser['id'];
  onClose: () => void;
}) {
  const { label, title, text, done } = useCopy(ACTION_COPY)[action];
  const Icon = ACTION_ICONS[action];
  const copy = useCopy(USERS_COPY);
  const { other } = useCopy(API_ERROR_COPY);
  const [reason, setReason] = useState('');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const act = useMutation({
    mutationFn: () => actOnUser(userId, action, reason),
    onSuccess: (user) => {
      queryClient.setQueryData(['user', userId], user);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      toast({ tone: 'compact', title: done });
      onClose();
    },
    // A refusal means the account is not as the screen shows it.
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: ['user', userId] }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!act.isPending) act.mutate();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent alert>
        <DialogIcon tone="neutral">
          <Icon aria-hidden="true" strokeWidth={2} />
        </DialogIcon>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{text}</DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {action === 'disable' ? (
            <Input
              label={copy.reasonField}
              maxLength={ADMIN_DISABLE_REASON_MAX}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="max-md:h-11"
            />
          ) : null}
          {act.isError ? (
            <p
              role="alert"
              className="rounded-notice bg-danger-soft px-3.5 py-3 text-small font-semibold text-danger"
            >
              {act.error instanceof ApiRequestError ? act.error.message : other}
            </p>
          ) : null}
          <DialogActions className="max-md:*:h-11">
            <DialogCancel asChild>
              <Button variant="secondary">{copy.cancel}</Button>
            </DialogCancel>
            <Button type="submit" loading={act.isPending}>
              {label}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
