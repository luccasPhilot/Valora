ALTER TABLE "transactions" ADD COLUMN "purchase_date" date;--> statement-breakpoint
-- Meia-noite UTC é só o dia, sem hora: vale o dia escrito. Com hora, vale o dia em São Paulo.
WITH "valid_dates" AS MATERIALIZED (
  SELECT "id", "raw"->'creditCardMetadata'->>'purchaseDate' AS "purchased_at"
  FROM "transactions"
  WHERE "raw"->'creditCardMetadata'->>'purchaseDate' ~ '^\d{4}-\d{2}-\d{2}T'
    AND pg_input_is_valid("raw"->'creditCardMetadata'->>'purchaseDate', 'timestamptz')
)
UPDATE "transactions"
SET "purchase_date" = CASE
  WHEN ("purchased_at"::timestamptz AT TIME ZONE 'UTC')::time = '00:00'
    THEN ("purchased_at"::timestamptz AT TIME ZONE 'UTC')::date
  ELSE ("purchased_at"::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date
END
FROM "valid_dates"
WHERE "transactions"."id" = "valid_dates"."id";
