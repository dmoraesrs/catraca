# F04 API de parceiros: contrato

Convenções em `docs/features/README.md`. Pré-requisitos: F01 a F03 no ar; A com um evento publicado
`$E1` (lotação 2, R$ 100,00) e um rascunho `$RASCUNHO`.

## Quality gates

`./scripts/gates.sh` termina com 0.

## Coverage Manifest

| Critério | Itens |
|---|---|
| F04-CA01 | F04-01 |
| F04-CA02 | F04-02 |
| F04-CA03 | F04-03, F04-04 |
| F04-CA04 | F04-05 |
| X-F04-F02-01 | F04-02, F04-06 |
| X-F04-F03-01 | F04-07, F04-08 |
| X-F04-F03-02 | F04-09, F04-10 |

## Itens

**F04-01** (HTTP API). Quando chama as três rotas sem `X-Api-Key` e com `X-Api-Key: errada`; então as
seis respostas são 401 com corpo exatamente `{"error":"unauthorized"}`.

**F04-02** (HTTP API). Quando `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events`; então 200 com um
array em que `$E1` aparece com `id`, `name`, `startsAt` (ISO com `-03:00`), `priceCents` 10000 e
`availableSeats` 2, e `$RASCUNHO` não aparece.

**F04-03** (HTTP API). Quando compra `$E1` com `{"buyerEmail":"t1@example.com","cardNumber":"4000000000000001"}`;
então 202 com `ticketId`, `code` de 8 caracteres e `status` `pending`.

**F04-04** (HTTP API). Quando compra com `cardNumber` `123`, com e-mail `nao-e-email`, sem corpo e com
JSON quebrado; então 422 `{"error":"invalid_request"}` em todos. Quando compra `$RASCUNHO` ou
`evt_inexistente` com corpo válido; então 404 `{"error":"event_not_available"}`. Quando compra um evento
sem vaga com corpo válido; então 409 `{"error":"sold_out"}`. Quando compra `evt_inexistente` com corpo
inválido; então 422 (corpo vem antes do evento).

**F04-05** (HTTP API). Quando consulta o `ticketId` de F04-03; então 200 com `ticketId`, `code`,
`eventId` igual a `$E1`, `status` e `checkedIn` `false`. Quando consulta `tkt_inexistente`; então 404
`{"error":"ticket_not_found"}`.

**F04-06** (HTTP API). Dado que A muda o preço de `$E1` para R$ 150,00; quando lista; então
`priceCents` é 15000 e `availableSeats` segue R05.

**F04-07** (HTTP API). Dado a compra de F04-03; quando consulta o ingresso 5 s depois; então `status`
`confirmed`.

**F04-08** (HTTP API). Dado um evento com 1 vaga; quando compra com `4000000000000004`; então a
listagem mostra `availableSeats` 0 durante 30 s, e aos 45 s o ingresso está `declined` e
`availableSeats` volta a 1.

**F04-09** (HTTP API, UI). Dado um evento que a API acabou de esgotar; quando o participante abre a
vitrine; então o evento mostra "Ingressos esgotados".

**F04-10** (HTTP API). Dado dois eventos novos de lotação 5; quando dispara, para cada um, 30 compras
simultâneas
(`seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c`);
então cada rodada mostra exatamente `5 202` e `25 409`.
