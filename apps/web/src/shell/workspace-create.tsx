/**
 * The form of a new workspace (ADR-082). It stands outside what a switch
 * remounts, so it can close itself and say so after the switch it causes.
 */
import { createWorkspaceInputSchema } from '@fintrack/shared';
import { Button, cn, DialogActions, Input, useToast } from '@fintrack/ui';
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ApiRequestError } from '../lib/api.js';
import { useCreateWorkspaceMutation } from '../lib/workspace.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from './form-overlay.js';

export const WORKSPACE_COPY = {
  label: 'Không gian',
  menu: 'Chọn không gian',
  current: 'Không gian hiện tại',
  create: 'Tạo không gian mới',
  full: 'Đã có tối đa 5 không gian',
  title: 'Tạo không gian mới',
  description: 'Không gian mới có ví Tiền mặt và các danh mục mặc định',
  name: 'Tên không gian',
  namePlaceholder: 'Ví dụ: Gia đình',
  cancel: 'Hủy',
  save: 'Tạo không gian',
  nameEmpty: 'Nhập tên không gian.',
  nameLong: 'Tên không gian tối đa 100 ký tự.',
  limit: 'Bạn đã có tối đa 5 không gian.',
  failed: 'Không thể tạo không gian lúc này. Vui lòng thử lại.',
  created: (name: string) => `Đã tạo và chuyển sang ${name}`,
} as const;

const OpenCreate = createContext<(() => void) | null>(null);

/** Opens the form; null outside the shell, where no menu offers it. */
export function useOpenWorkspaceCreate(): (() => void) | null {
  return useContext(OpenCreate);
}

export function WorkspaceCreateProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openForm = useMemo(() => () => setOpen(true), []);
  return (
    <OpenCreate value={openForm}>
      {children}
      <FormOverlay
        open={open}
        onOpenChange={setOpen}
        title={WORKSPACE_COPY.title}
        hint={null}
        description={WORKSPACE_COPY.description}
      >
        {open ? <WorkspaceFields onClose={() => setOpen(false)} /> : null}
      </FormOverlay>
    </OpenCreate>
  );
}

function WorkspaceFields({ onClose }: { onClose: () => void }) {
  const create = useCreateWorkspaceMutation();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = createWorkspaceInputSchema.safeParse({ name });
    if (!parsed.success) {
      setNameError(
        name.trim().length > 100
          ? WORKSPACE_COPY.nameLong
          : WORKSPACE_COPY.nameEmpty,
      );
      return;
    }
    setNameError(null);
    try {
      const created = await create.mutateAsync(parsed.data);
      onClose();
      toast({ title: WORKSPACE_COPY.created(created.name) });
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
        setNameError(WORKSPACE_COPY.limit);
        return;
      }
      setFormError(
        cause instanceof ApiRequestError
          ? cause.userMessage
          : WORKSPACE_COPY.failed,
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={create.isPending} className="contents">
        <Input
          label={WORKSPACE_COPY.name}
          placeholder={WORKSPACE_COPY.namePlaceholder}
          value={name}
          error={nameError ?? undefined}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />

        {formError ? (
          <p role="alert" className={cn(NOTICE, 'bg-danger-soft text-danger')}>
            {formError}
          </p>
        ) : null}

        <DialogActions className={FORM_ACTIONS}>
          <Button type="button" variant="secondary" onClick={onClose}>
            {WORKSPACE_COPY.cancel}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {WORKSPACE_COPY.save}
          </Button>
        </DialogActions>
      </fieldset>
    </form>
  );
}
