import { z } from 'zod';
import {
  idSchema,
  isoDateTimeSchema,
  vndAmountSchema,
  vndNonNegativeSchema,
  vndSignedTotalSchema,
} from './common.js';

export const walletTypeSchema = z.enum([
  'cash',
  'bank',
  'ewallet',
  'savings',
  'credit',
]);

/** The types a wallet can change among: a credit wallet is made by its debt. */
export const editableWalletTypeSchema = walletTypeSchema.exclude(['credit']);

// The swatches of the wallet form; theme.css holds a fill for each.
export const walletColorSchema = z.enum([
  'indigo',
  'magenta',
  'teal',
  'slate',
  'orange',
  'sky',
  'pink',
]);

/** The last digits of a card or an account, as the user types them. */
export const walletLast4Schema = z.string().regex(/^[0-9]{4}$/);

const walletNameSchema = z.string().trim().min(1).max(100);

// Quick add splits its input on these, which would cut such a name in two and
// could leave the name of another wallet. Names stored before may have them.
export const newWalletNameSchema = walletNameSchema.regex(
  /^[^,\r\n]*$/,
  'a wallet name cannot hold a comma or a line break',
);

export const walletSchema = z.object({
  id: idSchema,
  type: walletTypeSchema,
  name: walletNameSchema,
  openingBalance: vndNonNegativeSchema,
  creditLimit: vndAmountSchema.nullable(),
  balance: vndSignedTotalSchema,
  /** Null takes the color of the type. */
  color: walletColorSchema.nullable().default(null),
  last4: walletLast4Schema.nullable().default(null),
  /** Whether the total assets count the wallet. */
  includeInNetWorth: z.boolean().default(true),
  /** Set while the wallet is archived: no picker offers it (ADR-066). */
  archivedAt: isoDateTimeSchema.nullable().default(null),
});

const CASH_HAS_NO_DIGITS = {
  path: ['last4'],
  message: 'a cash wallet has no last digits',
};

export const createWalletInputSchema = z
  .strictObject({
    type: walletTypeSchema,
    name: newWalletNameSchema,
    openingBalance: vndNonNegativeSchema,
    creditLimit: vndAmountSchema.optional(),
    color: walletColorSchema.nullable().optional(),
    last4: walletLast4Schema.nullable().optional(),
    includeInNetWorth: z.boolean().optional(),
  })
  .refine(
    (wallet) => wallet.creditLimit === undefined || wallet.type === 'credit',
    {
      path: ['creditLimit'],
      message: 'creditLimit is only allowed on a credit wallet',
    },
  )
  .refine(
    (wallet) => wallet.type !== 'cash' || !wallet.last4,
    CASH_HAS_NO_DIGITS,
  );

/**
 * Only what is sent changes. The opening balance and the credit limit are not
 * edited. A name is checked as a new one only when it is sent.
 */
export const updateWalletInputSchema = z
  .strictObject({
    name: newWalletNameSchema.optional(),
    type: editableWalletTypeSchema.optional(),
    color: walletColorSchema.nullable().optional(),
    last4: walletLast4Schema.nullable().optional(),
    includeInNetWorth: z.boolean().optional(),
    /**
     * The balance that the wallet is to show: the difference from what it shows
     * now is recorded as an adjustment (ADR-067).
     */
    balance: vndNonNegativeSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Send at least one field to change',
  })
  .refine((input) => input.type !== 'cash' || !input.last4, CASH_HAS_NO_DIGITS);

/** Every wallet of the workspace, in its new order. */
export const reorderWalletsInputSchema = z.strictObject({
  ids: z
    // Lowercase, as the database returns them, so that ids compare as text.
    .array(idSchema.overwrite((id) => id.toLowerCase()))
    .min(1)
    .max(1000)
    .refine((ids) => new Set(ids).size === ids.length, 'must not repeat an id'),
});

/** What refuses an archive; each is the path of the API's refusal. */
export const walletArchiveRefusalSchema = z.enum(['balance', 'goal', 'debt']);

const archiveCount = z.number().int().min(0);

/** How many rules and goals an archive changes. */
const walletArchiveCounts = {
  /** The running recurring rules that use the wallet, which it pauses. */
  rules: archiveCount,
  /** The goals whose automatic contribution takes from it, which it turns off. */
  goals: archiveCount,
};

/** What the dialog reads before an archive. */
export const walletArchivePreviewSchema = z.object({
  refusal: walletArchiveRefusalSchema.nullable(),
  ...walletArchiveCounts,
});

/** The counts that the dialog showed: an archive that would differ is refused. */
export const walletArchiveInputSchema = z.strictObject(walletArchiveCounts);

export const walletArchiveResultSchema = z.object({
  wallet: walletSchema,
  ...walletArchiveCounts,
});

export type WalletArchiveRefusal = z.output<typeof walletArchiveRefusalSchema>;
export type WalletArchivePreview = z.output<typeof walletArchivePreviewSchema>;
export type WalletArchiveInput = z.output<typeof walletArchiveInputSchema>;
export type WalletArchiveResult = z.output<typeof walletArchiveResultSchema>;
export type WalletType = z.output<typeof walletTypeSchema>;
export type EditableWalletType = z.output<typeof editableWalletTypeSchema>;
export type WalletColor = z.output<typeof walletColorSchema>;
export type Wallet = z.output<typeof walletSchema>;
export type WalletWire = z.input<typeof walletSchema>;
export type CreateWalletInput = z.output<typeof createWalletInputSchema>;
export type CreateWalletInputWire = z.input<typeof createWalletInputSchema>;
export type UpdateWalletInput = z.output<typeof updateWalletInputSchema>;
export type ReorderWalletsInput = z.output<typeof reorderWalletsInputSchema>;
