## Why

O cartão "Cobranças recorrentes" está vazio, embora existam seis cobranças mensais ativas. A regra atual exige descrição e valor **idênticos** em três cobranças seguidas, e os dados de produção de 29/12/2026 quebram isso de três formas:

- **Troca de cartão.** Cada banco escreve a descrição de um jeito: um manda `APPLE.COM/BILL SAO PAULO BRA`, o outro `APPLE.COM/BILL`. Quando as cobranças mudaram de cartão, em novembro, todas as contagens recomeçaram.
- **Descrição que varia no mesmo cartão.** O mesmo serviço chega com outro intermediário ou outra cidade (`DM SPOTIFY STOCKHOLM BRA`, `DM SPOTIFY SAO PAULO BRA`, `EBN*SPOTIFY`).
- **Categoria do Pluggy errada.** Uma assinatura paga no exterior chega como "Transfers" e é descartada, mesmo estando em "Assinaturas" no Valora.

## What Changes

- **Agrupar pelo estabelecimento**, em qualquer cartão, e não mais pela descrição inteira.
- **Folga de 10% no valor, só na categoria "Assinaturas".** Nas outras, o valor continua tendo de ser idêntico.
- **"Transporte" nunca vira recorrente**, para combustível não aparecer.
- **"Assinaturas" vale mais que a categoria do Pluggy:** uma cobrança nessa categoria não é descartada por vir como "Transfer".
- **Uma cobrança a mais no meio não zera a contagem** (D5), e duas assinaturas do mesmo estabelecimento aparecem separadas.
- **Bancos arquivados ficam de fora** dos alertas de cobrança duplicada e de assinatura e das cobranças recorrentes (D7).
- **Um alerta por estabelecimento**, e não mais por descrição e valor. Os alertas existentes são convertidos, para os já dispensados não voltarem.
- A nota do cartão muda, porque a atual diz que só detecta cobranças de mesmo valor.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `alerts`: a regra de assinatura detectada, a identificação do alerta e a exclusão de bancos arquivados.
- `category-insights`: "Cobranças recorrentes" segue a regra nova, e a nota do cartão muda.

## Impact

- **Backend:** `alerts/detectors/`, `alert-charges.repository.ts` e uma migration que converte as chaves dos alertas de assinatura. Nenhuma tabela ou coluna nova.
- **API:** sem mudança de contrato.
- **Frontend:** a nota e a chave dos itens em `recurring-card.tsx`.
- **Documentos:** `docs/01`, `03`, `04` e `08`.
- **Dependências novas:** nenhuma.

**Roadmap:** corrige o item "Alertas" da Fase 2 de `docs/07-roadmap.md`, já concluído, e os achados D5 e D7 de `docs/08-revisao-e-proximas-fases.md`.

**Contraria um documento:** `docs/01-produto.md` diz que, na assinatura, descrição e valor precisam ser exatamente iguais. O texto é atualizado na mesma change.

## Fora do escopo

- Contas mensais de valor variável, como a de luz.
- Pix mensal para uma pessoa: continua de fora, salvo se você o puser em "Assinaturas".
- Reajuste acima de 10%, ou qualquer reajuste fora de "Assinaturas": a cobrança some até completar três meses no valor novo.
- Assinaturas anuais ou semanais.
- Marcar ou esconder uma cobrança recorrente à mão.
- A regra de cobrança duplicada, que só deixa de olhar bancos arquivados.
- Alerta de orçamento dispensado que renasce (D8): é outro mecanismo e fica para outra change.

Nada aqui entra no "Fora do escopo" de `docs/01-produto.md`.
