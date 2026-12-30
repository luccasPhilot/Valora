ALTER TABLE "investments" ADD COLUMN "held_from" date;--> statement-breakpoint
-- A marca passa da conexão para cada posição com saldo dela.
UPDATE "investments"
SET "held_from" = "connections"."investments_held_from"
FROM "connections"
WHERE "investments"."connection_id" = "connections"."id"
  AND "connections"."investments_held_from" IS NOT NULL
  AND "investments"."balance_cents" <> 0;--> statement-breakpoint
ALTER TABLE "connections" DROP COLUMN "investments_held_from";--> statement-breakpoint
-- Resgates falsos: dia, de 29/12/2026 em diante, em que duas ou mais posições de um banco ativo tinham
-- saldo na foto anterior e todas elas foram a zero juntas. Uma posição nova no mesmo dia não conta.
CREATE TEMPORARY TABLE "false_redemptions" AS
WITH "history" AS (
  SELECT
    "investments"."id" AS "investment_id",
    "investments"."connection_id",
    "investment_snapshots"."date",
    "investment_snapshots"."balance_cents",
    lag("investment_snapshots"."balance_cents") OVER "by_day" AS "previous_cents",
    lag("investment_snapshots"."date") OVER "by_day" AS "previous_day"
  FROM "investment_snapshots"
  JOIN "investments" ON "investments"."id" = "investment_snapshots"."investment_id"
  JOIN "connections" ON "connections"."id" = "investments"."connection_id"
  WHERE "investments"."source" = 'open_finance' AND "connections"."archived_at" IS NULL
  WINDOW "by_day" AS (
    PARTITION BY "investment_snapshots"."investment_id" ORDER BY "investment_snapshots"."date"
  )
), "zeroed_days" AS (
  SELECT "connection_id", "date"
  FROM "history"
  WHERE "date" >= '2026-12-29' AND "previous_cents" <> 0
  GROUP BY "connection_id", "date"
  HAVING count(*) >= 2 AND bool_and("balance_cents" = 0)
)
SELECT "history"."investment_id", "history"."previous_day" AS "last_funded_day"
FROM "history"
JOIN "zeroed_days" USING ("connection_id", "date")
WHERE "history"."previous_cents" <> 0;--> statement-breakpoint
-- As fotos zeradas até a próxima com saldo, ou até hoje se o banco ainda não voltou.
DELETE FROM "investment_snapshots" AS "zeroed"
USING "false_redemptions"
WHERE "zeroed"."investment_id" = "false_redemptions"."investment_id"
  AND "zeroed"."date" > "false_redemptions"."last_funded_day"
  AND "zeroed"."balance_cents" = 0
  AND NOT EXISTS (
    SELECT 1 FROM "investment_snapshots" AS "funded"
    WHERE "funded"."investment_id" = "zeroed"."investment_id"
      AND "funded"."date" > "false_redemptions"."last_funded_day"
      AND "funded"."date" < "zeroed"."date"
      AND "funded"."balance_cents" <> 0
  );--> statement-breakpoint
-- Devolve o saldo às que não voltaram. O bruto e os impostos gravados são do resgate falso.
UPDATE "investments"
SET
  "balance_cents" = "last_funded"."balance_cents",
  "held_from" = "last_funded"."date",
  "gross_cents" = NULL,
  "income_tax_cents" = NULL,
  "iof_cents" = NULL,
  "updated_at" = now()
FROM "false_redemptions", "investment_snapshots" AS "last_funded"
WHERE "investments"."id" = "false_redemptions"."investment_id"
  AND "investments"."balance_cents" = 0
  AND "last_funded"."investment_id" = "false_redemptions"."investment_id"
  AND "last_funded"."date" = "false_redemptions"."last_funded_day"
  AND NOT EXISTS (
    SELECT 1 FROM "investment_snapshots" AS "later"
    WHERE "later"."investment_id" = "investments"."id"
      AND "later"."date" > "false_redemptions"."last_funded_day"
  );--> statement-breakpoint
DROP TABLE "false_redemptions";
