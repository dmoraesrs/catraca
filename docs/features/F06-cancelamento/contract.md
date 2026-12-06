# F06 Cancelamento de evento: contrato

Convenções em `docs/features/README.md`. Pré-requisitos: F01 a F05 na `main` e no ar, modo padrão do
gateway (sem `GATEWAY_DELAY_SCALE`).

## Quality gates

`./scripts/gates.sh` termina com 0.

## Coverage Manifest

| Critério | Itens |
|---|---|
| F06-CA01 | F06-01, F06-02 |
| F06-CA02 | F06-03 |
| X-F06-F02-01 | F06-04 |
| X-F06-F03-01 | F06-05 |
| X-F06-F04-01 | F06-03, F06-07 |
| X-F06-F05-01 | F06-06 |
| X-F06-F04-F05-01 | F06-08 |

## Itens

**F06-01** (UI). Dado um rascunho de A; quando envia `POST /org/events/<id>/cancel`; então 409 com
"Só evento publicado pode ser cancelado" e o evento segue rascunho.

**F06-02** (UI). Dado um evento cancelado; quando A envia `/cancel` de novo e `/publish`; então 409 nos
dois, e o evento segue cancelado.

**F06-03** (HTTP API, UI). Dado o evento publicado `$E3` (lotação 5, R$ 50,00) com T5 comprado pela API
com `4000000000000003` e T6 com `4000000000000001` já `confirmed`; quando A cancela `$E3` antes de 30 s
da compra de T5; então em até 10 s `GET /api/partner/tickets/$T6` mostra `refunded` e `$T5` mostra
`cancelled`.

**F06-04** (UI). Dado `$E3` cancelado; quando A abre a gestão; então vê "Evento cancelado", sem
formulário de edição nem botão "Publicar". Quando envia `POST /org/events/$E3` com dados válidos;
então 409 com "Evento cancelado não pode ser alterado" e nada muda.

**F06-05** (HTTP API). Dado F06-03; quando passam 45 s da compra de T5; então `$T5` continua
`cancelled` e `$T6` continua `refunded`.

**F06-06** (UI). Dado `$E3` cancelado; quando A envia `POST /org/events/$E3/checkin` com o código de
T6; então a resposta mostra "Evento cancelado" (a página também mostra a mensagem no lugar do campo).
O painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e
Estornados 1.

**F06-07** (HTTP API, UI). Dado `$E3` cancelado; quando lista `GET /api/partner/events` e abre a
vitrine; então `$E3` não aparece em nenhuma. Quando compra `$E3` pela API com corpo válido; então 404
`{"error":"event_not_available"}`.

**F06-08** (HTTP API, UI). Dado um evento publicado com 2 compras confirmadas pela API, uma delas com
check-in feito por A; quando A abre o painel; então Confirmados 2 e Check-ins 1. Quando A cancela;
então Estornados 2, Confirmados 0, Receita R$ 0,00, e as duas consultas da API mostram `refunded`.
