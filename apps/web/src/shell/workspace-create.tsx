/**
 * The form of a new workspace (ADR-082). It stands outside what a switch
 * remounts, so it can close itself and say so after the switch it causes.
 */
import { createWorkspaceInputSchema } from '@fintrack/shared';
import {
  Button,
  cn,
  DialogActions,
  Input,
  useCopy,
  useToast,
} from '@fintrack/ui';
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
import { SHELL_COPY } from './copy.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from './form-overlay.js';

const OpenCreate = createContext<(() => void) | null>(null);

/** Opens the form; null outside the shell, where no menu offers it. */
export function useOpenWorkspaceCreate(): (() => void) | null {
  return useContext(OpenCreate);
}

export function WorkspaceCreateProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openForm = useMemo(() => () => setOpen(true), []);
  const copy = useCopy(SHELL_COPY).workspace;
  return (
    <OpenCreate value={openForm}>
      {children}
      <FormOverlay
        open={open}
        onOpenChange={setOpen}
        title={copy.title}
        hint={null}
        description={copy.description}
      >
        {open ? <WorkspaceFields onClose={() => setOpen(false)} /> : null}
      </FormOverlay>
    </OpenCreate>
  );
}

function WorkspaceFields({ onClose }: { onClose: () => void }) {
  const create = useCreateWorkspaceMutation();
  const { toast } = useToast();
  const copy = useCopy(SHELL_COPY).workspace;
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = createWorkspaceInputSchema.safeParse({ name });
    if (!parsed.success) {
      setNameError(name.trim().length > 100 ? copy.nameLong : copy.nameEmpty);
      return;
    }
    setNameError(null);
    try {
      const created = await create.mutateAsync(parsed.data);
      onClose();
      toast({ title: copy.created(created.name) });
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
        setNameError(copy.limit);
        return;
      }
      setFormError(
        cause instanceof ApiRequestError ? cause.userMessage : copy.failed,
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={create.isPending} className="contents">
        <Input
          label={copy.name}
          placeholder={copy.namePlaceholder}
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
            {copy.cancel}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {copy.save}
          </Button>
        </DialogActions>
      </fieldset>
    </form>
  );
}
