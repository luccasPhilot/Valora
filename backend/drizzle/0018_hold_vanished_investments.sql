ALTER TABLE "connections" ADD COLUMN "investments_held_from" date;--> statement-breakpoint
-- Banco ativo que foi inteiro a zero desde 01/12/2026: marca com o último dia em que havia saldo.
UPDATE "connections"
SET "investments_held_from" = "last_funded"."day"
FROM (
  SELECT "investments"."connection_id", max("investment_snapshots"."date") AS "day"
  FROM "investments"
  JOIN "investment_snapshots" ON "investment_snapshots"."investment_id" = "investments"."id"
  WHERE "investments"."source" = 'open_finance' AND "investment_snapshots"."balance_cents" <> 0
  GROUP BY "investments"."connection_id"
) AS "last_funded"
WHERE "connections"."id" = "last_funded"."connection_id"
  AND "connections"."archived_at" IS NULL
  -- O último dia com saldo pode ser a véspera; a primeira foto zerada é de 01/12 em diante.
  AND "last_funded"."day" >= '2026-11-30'
  AND NOT EXISTS (
    SELECT 1 FROM "investments"
    WHERE "investments"."connection_id" = "connections"."id" AND "investments"."balance_cents" <> 0
  );--> statement-breakpoint
-- Devolve o saldo só às posições que tinham saldo naquele dia; as que zeraram antes ficam como estão.
UPDATE "investments"
SET "balance_cents" = "investment_snapshots"."balance_cents", "updated_at" = now()
FROM "connections", "investment_snapshots"
WHERE "investments"."connection_id" = "connections"."id"
  AND "investment_snapshots"."investment_id" = "investments"."id"
  AND "investment_snapshots"."date" = "connections"."investments_held_from"
  AND "investment_snapshots"."balance_cents" <> 0;--> statement-breakpoint
DELETE FROM "investment_snapshots"
USING "investments", "connections"
WHERE "investment_snapshots"."investment_id" = "investments"."id"
  AND "investments"."connection_id" = "connections"."id"
  AND "investment_snapshots"."date" > "connections"."investments_held_from"
  AND "investment_snapshots"."balance_cents" = 0
  AND "investments"."balance_cents" <> 0;--> statement-breakpoint
-- Banco que já voltou: a foto zerada entre duas com saldo é falsa.
DELETE FROM "investment_snapshots" AS "zeroed"
USING "investments"
WHERE "zeroed"."investment_id" = "investments"."id"
  AND "investments"."source" = 'open_finance'
  AND "zeroed"."balance_cents" = 0
  AND "zeroed"."date" >= '2026-12-01'
  AND EXISTS (
    SELECT 1 FROM "investment_snapshots" AS "before"
    WHERE "before"."investment_id" = "zeroed"."investment_id"
      AND "before"."date" < "zeroed"."date" AND "before"."balance_cents" <> 0
  )
  AND EXISTS (
    SELECT 1 FROM "investment_snapshots" AS "after"
    WHERE "after"."investment_id" = "zeroed"."investment_id"
      AND "after"."date" > "zeroed"."date" AND "after"."balance_cents" <> 0
  );
