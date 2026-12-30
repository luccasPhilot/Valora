-- O alerta de assinatura passa a ser um por estabelecimento. Sem converter as chaves antigas
-- (`subscription_detected:<valor>:<descrição>`), os alertas já dispensados voltariam. A chave nova segue
-- `merchantKey` (backend/src/modules/alerts/detectors/merchant-key.ts).
CREATE TEMPORARY TABLE "converted_alerts" AS
WITH "described" AS (
  SELECT
    "id", "created_at", "dismissed_at", "resolved_at",
    regexp_replace("dedupe_key", '^subscription_detected:-?[0-9]+:', '') AS "description"
  FROM "alerts"
  WHERE "type" = 'subscription_detected' AND "dedupe_key" ~ '^subscription_detected:-?[0-9]+:'
)
SELECT
  "id", "created_at", "dismissed_at", "resolved_at",
  'subscription_detected:' || coalesce(
    (
      SELECT "words"."word"
      FROM (
        SELECT regexp_replace("raw_word", '[^A-Z0-9]', '', 'g') AS "word", "position"
        FROM regexp_split_to_table("description", '[[:space:]*]+')
          WITH ORDINALITY AS "split" ("raw_word", "position")
      ) AS "words"
      WHERE "words"."word" ~ '^[A-Z]{4}'
        AND "words"."word" NOT IN (
          'ENVIADO', 'RECEBIDO', 'PAGAMENTO', 'COMPRA', 'DEBITO', 'CREDITO', 'CARTAO', 'BOLETO',
          'PAYPAL', 'EBANX', 'MERCADOPAGO', 'PAGSEGURO'
        )
      ORDER BY "words"."position"
      LIMIT 1
    ),
    "description"
  ) AS "new_key"
FROM "described";--> statement-breakpoint
-- Só um alerta aberto por chave (índice único parcial): fica o dispensado ou, sem nenhum, o mais antigo.
UPDATE "alerts"
SET "resolved_at" = now()
FROM (
  SELECT
    "id",
    row_number() OVER (
      PARTITION BY "new_key" ORDER BY "dismissed_at" IS NULL, "created_at", "id"
    ) AS "rank"
  FROM "converted_alerts"
  WHERE "resolved_at" IS NULL
) AS "ranked"
WHERE "alerts"."id" = "ranked"."id" AND "ranked"."rank" > 1;--> statement-breakpoint
UPDATE "alerts"
SET "dedupe_key" = "converted_alerts"."new_key"
FROM "converted_alerts"
WHERE "alerts"."id" = "converted_alerts"."id";--> statement-breakpoint
DROP TABLE "converted_alerts";
