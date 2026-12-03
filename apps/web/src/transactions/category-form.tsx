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
import { Button, cn, DialogActions, Input } from '@fintrack/ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiRequestError } from '../lib/api.js';
import { useCreateCategoryMutation } from '../lib/workspace.js';
import { FORM_ACTIONS, FormOverlay, NOTICE } from '../shell/form-overlay.js';
import { getCategoryIcon, getCategoryTint } from './category-visuals.js';

export const CATEGORY_FORM_COPY = {
  title: 'Tạo danh mục mới',
  description: 'Nhập tên, biểu tượng và màu của danh mục',
  name: 'Tên danh mục',
  namePlaceholder: 'Ví dụ: Thú cưng',
  icon: 'Biểu tượng',
  color: 'Màu',
  cancel: 'Hủy',
  save: 'Tạo danh mục',
  nameEmpty: 'Nhập tên danh mục.',
  nameTaken: 'Đã có danh mục cùng tên.',
  failed: 'Không thể tạo danh mục lúc này. Vui lòng thử lại.',
} as const;

const ICON_LABELS: Record<CategoryIcon, string> = {
  utensils: 'Ăn uống',
  coffee: 'Cà phê',
  car: 'Đi lại',
  zap: 'Hóa đơn',
  'shopping-bag': 'Mua sắm',
  clapperboard: 'Giải trí',
  'heart-pulse': 'Sức khỏe',
  'graduation-cap': 'Học tập',
  briefcase: 'Công việc',
  gift: 'Quà tặng',
  coins: 'Tiền',
  ellipsis: 'Khác',
};

const COLOR_LABELS: Record<CategoryColorToken, string> = {
  amber: 'Vàng',
  blue: 'Xanh dương',
  green: 'Xanh lá',
  mint: 'Xanh ngọc',
  peach: 'Cam',
  pink: 'Hồng',
  sky: 'Xanh trời',
  violet: 'Tím',
};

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
  return (
    <FormOverlay
      open={open}
      onOpenChange={onOpenChange}
      title={CATEGORY_FORM_COPY.title}
      hint={null}
      description={CATEGORY_FORM_COPY.description}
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
      setNameError(CATEGORY_FORM_COPY.nameEmpty);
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
        setNameError(CATEGORY_FORM_COPY.nameTaken);
        return;
      }
      setFormError(
        cause instanceof ApiRequestError
          ? cause.userMessage
          : CATEGORY_FORM_COPY.failed,
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <fieldset disabled={create.isPending} className="contents">
        <Input
          label={CATEGORY_FORM_COPY.name}
          placeholder={CATEGORY_FORM_COPY.namePlaceholder}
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
            {CATEGORY_FORM_COPY.icon}
          </span>
          <div
            role="radiogroup"
            aria-label={CATEGORY_FORM_COPY.icon}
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
                  aria-label={ICON_LABELS[option]}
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
            {CATEGORY_FORM_COPY.color}
          </span>
          <div
            role="radiogroup"
            aria-label={CATEGORY_FORM_COPY.color}
            className="flex flex-wrap gap-2.5"
          >
            {categoryColorTokenSchema.options.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={option === color}
                aria-label={COLOR_LABELS[option]}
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
            {CATEGORY_FORM_COPY.cancel}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {CATEGORY_FORM_COPY.save}
          </Button>
        </DialogActions>
      </fieldset>
    </form>
  );
}
