/** The confirmation of an archive, as M-WalletArchive draws it (ADR-066). */
import { walletArchiveRefusalSchema, type Wallet } from '@fintrack/shared';
import {
  Button,
  cn,
  Dialog,
  DialogActions,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogIcon,
  DialogTitle,
  Skeleton,
  useCopy,
  useLanguage,
} from '@fintrack/ui';
import { Archive } from 'lucide-react';
import { useState } from 'react';
import { ApiRequestError } from '../lib/api.js';
import {
  useArchiveWalletMutation,
  useWalletArchivePreviewQuery,
} from '../lib/workspace.js';
import { NOTICE } from '../shell/form-overlay.js';
import { ARCHIVE_COPY, ARCHIVE_REFUSALS, archiveText } from './copy.js';

export function ArchiveDialog({
  open,
  wallet,
  workspaceId,
  onClose,
  onArchived,
  onCloseAutoFocus,
}: {
  open: boolean;
  wallet: Wallet;
  workspaceId: string;
  onClose: () => void;
  onArchived: (wallet: Wallet) => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        alert
        className="w-[min(440px,calc(100%-3rem))]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {open ? (
          <Confirmation
            wallet={wallet}
            workspaceId={workspaceId}
            onArchived={onArchived}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Confirmation({
  wallet,
  workspaceId,
  onArchived,
}: {
  wallet: Wallet;
  workspaceId: string;
  onArchived: (wallet: Wallet) => void;
}) {
  const preview = useWalletArchivePreviewQuery(workspaceId, wallet.id);
  const archive = useArchiveWalletMutation(workspaceId);
  const copy = useCopy(ARCHIVE_COPY);
  const refusals = useCopy(ARCHIVE_REFUSALS);
  const language = useLanguage();
  const [problem, setProblem] = useState<string | null>(null);
  const found = preview.data;
  const refusal = found?.refusal ?? null;

  async function confirm() {
    if (!found) return;
    setProblem(null);
    try {
      const { wallet: archived } = await archive.mutateAsync({
        walletId: wallet.id,
        shown: { rules: found.rules, goals: found.goals },
      });
      onArchived(archived);
    } catch (cause) {
      const path =
        cause instanceof ApiRequestError ? cause.details[0]?.path[0] : null;
      if (path === 'counts') setProblem(copy.changed);
      else if (!walletArchiveRefusalSchema.safeParse(path).success) {
        setProblem(
          cause instanceof ApiRequestError ? cause.userMessage : copy.failed,
        );
        return;
      }
      // The dialog then says what holds now.
      await preview.refetch();
    }
  }

  return (
    <>
      <DialogIcon tone="neutral">
        <Archive />
      </DialogIcon>
      <DialogTitle className="break-words">
        {refusal ? copy.refusedTitle(wallet.name) : copy.title(wallet.name)}
      </DialogTitle>
      <DialogDescription>
        {refusal
          ? refusals[refusal]
          : found
            ? archiveText(found.rules, found.goals, language)
            : copy.text}
      </DialogDescription>
      {found ? null : preview.isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-small text-danger">
            {copy.checkFailed}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void preview.refetch()}
          >
            {copy.retry}
          </Button>
        </div>
      ) : (
        <div role="status" aria-label={copy.checking}>
          <Skeleton className="h-4 w-2/3" />
        </div>
      )}
      {problem && !refusal ? (
        <p role="alert" className={cn(NOTICE, 'bg-warning-soft text-warning')}>
          {problem}
        </p>
      ) : null}
      <DialogActions className="max-md:*:h-11">
        <DialogCancel asChild>
          <Button variant="secondary">
            {refusal ? copy.close : copy.cancel}
          </Button>
        </DialogCancel>
        {refusal ? null : (
          <Button
            disabled={!found || preview.isFetching}
            loading={archive.isPending}
            onClick={() => void confirm()}
          >
            {copy.action}
          </Button>
        )}
      </DialogActions>
    </>
  );
}
