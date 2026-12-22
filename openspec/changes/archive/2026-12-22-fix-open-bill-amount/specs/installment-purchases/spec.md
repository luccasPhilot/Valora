## MODIFIED Requirements

### Requirement: Tela Parcelamentos
A tela `/parcelamentos` MUST aparecer no menu, no grupo "Planejamento", com o nome "Parcelamentos" e o ícone `layers`. A tela MUST mostrar:
- o cartão-herói "Falta pagar em parcelas", com o total que falta, e o contexto "em N compras · última parcela em <mês de ano>";
- "Comprometido por mês": as somas de `months` numa lista simples, com o mês da fatura e o valor, sem barra;
- "Limite ocupado por parcelas": uma linha por cartão, com nome e final, o valor que falta e "X% do limite", ou só o valor quando o banco não informar o limite;
- o filtro "Cartão" (Todos ou um cartão), guardado no endereço (`?cartao=<id>`);
- a lista "Em andamento": uma linha por compra, com o logo do estabelecimento ou o ícone da categoria, a descrição, o selo "1 de 3", "Cartão · comprada em dd/mm/aaaa", o valor da parcela, uma barra de progresso das parcelas pagas (`primary`), "Pago R$ X · Falta R$ Y" e "Última parcela na fatura de <mês de ano>". Tocar na linha abre o detalhe da compra. Ela mostra as 5 primeiras e "Mostrar mais N";
- a seção recolhida "Quitadas (N)", com a mesma linha e paginação.

A barra de progresso MUST NOT usar a cor do status de orçamento nem vermelho. A tela MUST ter os estados carregando (skeleton), vazio e erro, funcionar de 320 px a 1440 px nos dois temas sem rolagem horizontal e respeitar "Ocultar valores". O título da aba MUST ser "Parcelamentos | Valora".

#### Scenario: Compra recém-feita
- **WHEN** a única compra em andamento é a de 3 × R$ 130,68, comprada em 17/12/2026, sem parcela paga
- **THEN** o herói mostra "R$ 392,04" com "em 1 compra · última parcela em março de 2027", e a linha da compra mostra "1 de 3", "R$ 130,68", "Pago R$ 0,00 · Falta R$ 392,04" e "Última parcela na fatura de março de 2027"

#### Scenario: Sem compras em andamento
- **WHEN** não há compra em andamento
- **THEN** a tela mostra o estado vazio "Nenhuma compra parcelada em andamento", e a seção "Quitadas" continua disponível se houver quitadas

#### Scenario: Filtro por cartão
- **WHEN** o usuário escolhe o cartão GOLD no filtro
- **THEN** o endereço passa a ter `?cartao=<id do GOLD>`, e o herói, os meses, o limite e as listas mostram só o GOLD

#### Scenario: Valores ocultos
- **WHEN** "Ocultar valores" está ligado
- **THEN** os valores viram `R$ ••••`, e o número de parcelas e as barras de progresso continuam

#### Scenario: Erro
- **WHEN** a API falha ou responde fora do formato
- **THEN** a tela mostra o estado de erro com "Tentar de novo"
