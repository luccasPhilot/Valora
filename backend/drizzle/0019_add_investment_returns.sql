CREATE TABLE "market_indices" (
	"code" text NOT NULL,
	"date" date NOT NULL,
	"percent" numeric(12, 8) NOT NULL,
	CONSTRAINT "market_indices_code_date_pk" PRIMARY KEY("code","date"),
	CONSTRAINT "market_indices_code_check" CHECK ("market_indices"."code" in ('CDI', 'SELIC', 'IPCA'))
);
--> statement-breakpoint
ALTER TABLE "investment_snapshots" ADD COLUMN "applied_cents" bigint;--> statement-breakpoint
ALTER TABLE "investment_snapshots" ADD COLUMN "gross_cents" bigint;--> statement-breakpoint
ALTER TABLE "investment_snapshots" ADD COLUMN "unit_price" numeric(20, 8);--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "applied_cents" bigint;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "gross_cents" bigint;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "income_tax_cents" bigint;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "iof_cents" bigint;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "indexer" text;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "indexer_percent" numeric;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "fixed_annual_percent" numeric;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "last_twelve_months_percent" numeric;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "purchase_date" date;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "issuer_name" text;--> statement-breakpoint
ALTER TABLE "investments" ADD COLUMN "pays_coupon" boolean;--> statement-breakpoint
ALTER TABLE "investments" ADD CONSTRAINT "investments_applied_positive_check" CHECK ("investments"."applied_cents" > 0);--> statement-breakpoint
-- Preenche as posições já gravadas a partir do `raw`, com o mesmo resultado do `PluggyClient`. As
-- funções temporárias devolvem nulo para um valor em formato inesperado: uma migration que falha
-- impede o backend de subir.
CREATE FUNCTION pg_temp.raw_number("raw" jsonb, "key" text) RETURNS numeric LANGUAGE sql AS $$
  SELECT CASE WHEN jsonb_typeof("raw"->"key") = 'number' THEN ("raw"->>"key")::numeric END
$$;--> statement-breakpoint
-- A conta é em ponto flutuante, como no JavaScript, para o centavo arredondado ser o mesmo.
CREATE FUNCTION pg_temp.raw_cents("raw" jsonb, "key" text) RETURNS bigint LANGUAGE sql AS $$
  SELECT CASE
    WHEN abs(pg_temp.raw_number("raw", "key")) * 100 <= 9007199254740991
      THEN floor(pg_temp.raw_number("raw", "key")::float8 * 100 + 0.5)::bigint
  END
$$;--> statement-breakpoint
-- Meia-noite UTC é só o dia, sem hora: vale o dia escrito. Com hora, vale o dia em São Paulo.
CREATE FUNCTION pg_temp.raw_day("raw" jsonb, "key" text) RETURNS date LANGUAGE sql AS $$
  SELECT CASE
    WHEN "raw"->>"key" !~ '^\d{4}-\d{2}-\d{2}'
      OR NOT pg_input_is_valid("raw"->>"key", 'timestamptz') THEN NULL
    WHEN (("raw"->>"key")::timestamptz AT TIME ZONE 'UTC')::time = '00:00'
      THEN (("raw"->>"key")::timestamptz AT TIME ZONE 'UTC')::date
    ELSE (("raw"->>"key")::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date
  END
$$;--> statement-breakpoint
-- Zero em `amountOriginal`, `rate` e `fixedAnnualRate` é como o banco diz que o título não tem o dado.
UPDATE "investments"
SET
  "applied_cents" = nullif(greatest(pg_temp.raw_cents("raw", 'amountOriginal'), 0), 0),
  "indexer" = CASE
    WHEN jsonb_typeof("raw"->'rateType') = 'string'
      AND pg_temp.raw_number("raw", 'rate') IS DISTINCT FROM 0 THEN nullif("raw"->>'rateType', '')
  END,
  "indexer_percent" = nullif(pg_temp.raw_number("raw", 'rate'), 0),
  "fixed_annual_percent" = nullif(pg_temp.raw_number("raw", 'fixedAnnualRate'), 0),
  "last_twelve_months_percent" = pg_temp.raw_number("raw", 'lastTwelveMonthsRate'),
  "purchase_date" = pg_temp.raw_day("raw", 'purchaseDate'),
  "due_date" = pg_temp.raw_day("raw", 'dueDate'),
  "issuer_name" = CASE
    WHEN jsonb_typeof("raw"->'issuer') = 'string' THEN nullif(btrim("raw"->>'issuer'), '')
  END,
  "pays_coupon" = CASE
    WHEN jsonb_typeof("raw"->'couponPayment'->'hasCoupon') = 'boolean'
      THEN ("raw"->'couponPayment'->>'hasCoupon')::boolean
  END
WHERE "source" = 'open_finance';--> statement-breakpoint
-- Num banco com os valores mantidos, o `raw` já diz que tudo foi resgatado: o bruto e os impostos dele
-- não são os do saldo guardado e ficam nulos.
UPDATE "investments"
SET
  "gross_cents" = pg_temp.raw_cents("raw", 'amount'),
  "income_tax_cents" = pg_temp.raw_cents("raw", 'taxes'),
  "iof_cents" = pg_temp.raw_cents("raw", 'taxes2')
WHERE "source" = 'open_finance' AND pg_temp.raw_cents("raw", 'balance') = "balance_cents";--> statement-breakpoint
DROP FUNCTION pg_temp.raw_cents, pg_temp.raw_day, pg_temp.raw_number;
