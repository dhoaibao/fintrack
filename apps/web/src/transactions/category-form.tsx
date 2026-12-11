/** The form of a category of one's own, over the form that asked (ADR-062). */
import {
  categoryColorTokenSchema,
  categoryIconSchema,
  createCategoryInputSchema,
  type Category,
  type CategoryColorToken,
  type CategoryIcon,
  type CategoryKind,
} from '@fintrack/shared';
import { Button, cn, DialogActions, Input, useCopy } from '@fintrack/ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiRequestError } from '../lib/api.js';
import { useCreateCategoryMutation } from '../lib/workspace.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from '../shell/form-overlay.js';
import { getCategoryIcon, getCategoryTint } from './category-visuals.js';
import { CATEGORY_FORM_COPY } from './copy.js';

const groupLabel = 'text-small leading-[19px] font-semibold text-text-2';
const choiceRing =
  'ring-2 ring-primary ring-offset-2 ring-offset-surface dark:ring-offset-surface-2';

export function CategoryForm({
  open,
  onOpenChange,
  workspaceId,
  kind,
  onCreated,
  returnFocusTo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  /** Of the picker that asked. */
  kind: CategoryKind;
  onCreated: (category: Category) => void;
  /** The id of the field of that picker, which gets the focus back. */
  returnFocusTo: string;
}) {
  const copy = useCopy(CATEGORY_FORM_COPY);
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={copy.title}
      hint={null}
      description={copy.description}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById(returnFocusTo)?.focus();
      }}
    >
      {open ? (
        <CategoryFields
          workspaceId={workspaceId}
          kind={kind}
          onClose={() => onOpenChange(false)}
          onCreated={onCreated}
        />
      ) : null}
    </FormOverlay>
  );
}

function CategoryFields({
  workspaceId,
  kind,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  kind: CategoryKind;
  onClose: () => void;
  onCreated: (category: Category) => void;
}) {
  const create = useCreateCategoryMutation(workspaceId);
  const copy = useCopy(CATEGORY_FORM_COPY);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<CategoryIcon>('ellipsis');
  const [color, setColor] = useState<CategoryColorToken>('blue');
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // A write that ends after the form was closed picks and closes nothing.
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = createCategoryInputSchema.safeParse({
      name,
      kind,
      icon,
      colorToken: color,
    });
    if (!parsed.success) {
      setNameError(copy.nameEmpty);
      return;
    }
    setNameError(null);
    try {
      const created = await create.mutateAsync(parsed.data);
      if (!shown.current) return;
      onCreated(created);
      onClose();
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === 'CONFLICT') {
        setNameError(copy.nameTaken);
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
          maxLength={100}
          error={nameError ?? undefined}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />

        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className={groupLabel}>
            {copy.icon}
          </span>
          <div
            role="radiogroup"
            aria-label={copy.icon}
            className="flex flex-wrap gap-2.5"
          >
            {categoryIconSchema.options.map((option) => {
              const Icon = getCategoryIcon(option);
              const chosen = option === icon;
              const tint = getCategoryTint(color);
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={copy.icons[option]}
                  onClick={() => setIcon(option)}
                  className={cn(
                    'flex size-11 cursor-pointer items-center justify-center rounded-[12px] outline-hidden focus-visible:shadow-halo-button',
                    chosen
                      ? [tint.bg, tint.fg, choiceRing]
                      : 'bg-surface-2 text-text-2 dark:bg-surface-3',
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className={groupLabel}>
            {copy.color}
          </span>
          <div
            role="radiogroup"
            aria-label={copy.color}
            className="flex flex-wrap gap-2.5"
          >
            {categoryColorTokenSchema.options.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={option === color}
                aria-label={copy.colors[option]}
                onClick={() => setColor(option)}
                className={cn(
                  // The area of a finger is 44px around the 32px swatch.
                  'relative size-8 cursor-pointer rounded-icon outline-hidden after:absolute after:-inset-1.5 focus-visible:shadow-halo-button',
                  getCategoryTint(option).dot,
                  option === color && choiceRing,
                )}
              />
            ))}
          </div>
        </div>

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
