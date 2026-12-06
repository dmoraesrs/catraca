# F03 Vitrine, compra e gateway: contrato

Convenções em `docs/features/README.md`. Pré-requisitos: F01 e F02 no ar; um evento publicado de A
com lotação 2 e preço R$ 100,00 (criado pela tela de F02); uma conta de participante nova criada em
`/signup`.

## Quality gates

`./scripts/gates.sh` termina com 0 (inclui o teste de concorrência em 3 rodadas).

## Coverage Manifest

| Critério | Itens |
|---|---|
| F03-CA01 | F03-01 |
| F03-CA02 | F03-02, F03-03 |
| F03-CA03 | F03-04 |
| F03-CA04 | F03-05 |
| F03-CA05 | F03-06 |
| F03-CA06 | F03-07 |
| F03-CA07 | F03-08 |
| X-F03-F01-01 | F03-09 |
| X-F03-F02-01 | F03-10 |
| X-F03-F02-02 | F03-11 |
| X-F03-F02-03 | F03-12 |

## Itens

**F03-01** (UI). Dado o participante logado; quando envia `POST /events/<id>/purchase` com
`cardNumber=4000000000000001`; então a resposta chega em menos de 1 s, redireciona para `/me/tickets`
e o ingresso aparece como "pendente".

**F03-02** (UI). Dado o ingresso de F03-01; quando recarrega `/me/tickets` até 5 s depois da compra;
então o status é "confirmado".

**F03-03** (UI). Dado um evento com 1 vaga; quando o participante compra com `4000000000000002`; então
o ingresso nasce "pendente", em até 5 s fica "recusado" e a vitrine volta a mostrar a vaga.

**F03-04** (UI). Dado um evento de lotação 1; quando o participante compra com `4000000000000004`;
então durante 30 s a vitrine mostra "Ingressos esgotados" para esse evento; depois de 41 s o ingresso
está "recusado" e o evento volta a ter 1 vaga.

**F03-05** (UI). Dado um evento sem vaga; quando a vitrine é aberta; então o cartão do evento mostra
"Ingressos esgotados" e não tem botão "Comprar". Quando o participante envia a compra mesmo assim;
então 409 com "Ingressos esgotados".

**F03-06** (CLI). Quando o avaliador roda `./scripts/gates.sh`; então o teste
`trinta_compras_simultaneas_criam_exatamente_cinco` passa (3 rodadas, cada uma com 5 ingressos criados
e 25 `sold_out`).

**F03-07** (UI). Dado dois participantes com compras; quando cada um abre `/me/tickets`; então vê
evento, status e código de 8 caracteres de cada ingresso seu e não vê o código do outro.

**F03-08** (UI). Quando o participante compra com `cardNumber=123`; então 422 com "Número do cartão
deve ter 16 dígitos" e `/me/tickets` não ganha linha nova.

**F03-09** (UI). Dado uma conta criada agora em `/signup` (F01); quando compra pela vitrine; então o
ingresso aparece em `/me/tickets` dessa conta. Dado um visitante; quando envia a compra; então 302
para `/login`.

**F03-10** (UI). Dado um rascunho de A (F02); quando a vitrine é aberta; então o rascunho não aparece e
`POST /events/<id>/purchase` responde 404 com "Evento indisponível". Depois de publicado, aparece com o
número de vagas disponíveis.

**F03-11** (Banco). Dado um ingresso comprado a R$ 100,00; quando A muda o preço para R$ 150,00 e o
participante compra de novo; então `SELECT price_cents FROM tickets WHERE event_id = ...` mostra
10000 no primeiro e 15000 no segundo.

**F03-12** (UI). Dado um evento de lotação 2 com 2 ingressos pendentes (cartão `4000000000000004`);
quando A tenta reduzir a lotação para 1; então 422 com "Lotação não pode ser menor que as vagas
ocupadas (2)".
