-- Keys the default categories that already exist. A row is keyed only when it
-- was made with its workspace (same created_at, from one transaction), is of
-- the default's kind, and holds its Vietnamese or English name. Stored names
-- are not touched.
UPDATE "categories" AS c
SET "default_key" = d.key
FROM "workspaces" AS w,
  (VALUES
    ('food', 'expense', 'Ăn uống', 'Food and drink'),
    ('transport', 'expense', 'Di chuyển', 'Transport'),
    ('bills', 'expense', 'Hóa đơn', 'Bills'),
    ('shopping', 'expense', 'Mua sắm', 'Shopping'),
    ('entertainment', 'expense', 'Giải trí', 'Entertainment'),
    ('health', 'expense', 'Sức khỏe', 'Health'),
    ('education', 'expense', 'Học tập', 'Education'),
    ('other', 'expense', 'Khác', 'Other'),
    ('salary', 'income', 'Lương', 'Salary'),
    ('bonus', 'income', 'Thưởng', 'Bonus'),
    ('otherIncome', 'income', 'Thu nhập khác', 'Other income')
  ) AS d(key, kind, vi, en)
WHERE c."workspace_id" = w."id"
  AND c."created_at" = w."created_at"
  AND c."parent_id" IS NULL
  AND c."kind" = d.kind
  AND c."name" IN (d.vi, d.en);--> statement-breakpoint
-- Coffee is the child of the Food row of its own workspace.
UPDATE "categories" AS c
SET "default_key" = 'coffee'
FROM "categories" AS p
WHERE c."parent_id" = p."id"
  AND c."workspace_id" = p."workspace_id"
  AND p."default_key" = 'food'
  AND c."kind" = 'expense'
  AND c."created_at" = p."created_at"
  AND c."name" IN ('Cà phê', 'Coffee');
