# F05 Check-in e painel: contrato

Convenções em `docs/features/README.md`. Pré-requisitos: F01 a F03 no ar; A com o evento `$E1`
publicado (lotação 2, R$ 100,00). Ingressos criados pela vitrine (participante) ou pela API, quando F04
estiver na `main`. Cada número do painel é lido por
`curl -s -b a.txt $WEB/org/events/$E1 | grep -o 'data-metric="[a-z]*">[^<]*'`.

## Quality gates

`./scripts/gates.sh` termina com 0.

## Coverage Manifest

| Critério | Itens |
|---|---|
| F05-CA01 | F05-01 |
| F05-CA02 | F05-02 |
| F05-CA03 | F05-03 |
| X-F05-F01-01 | F05-04 |
| X-F05-F02-01 | F05-05 |
| X-F05-F03-01 | F05-03, F05-06 |

## Itens

**F05-01** (UI). Dado em `$E1` um ingresso confirmado C1 e um pendente C2 (cartão final 0004); quando A
envia `POST /org/events/$E1/checkin` com `code=C1`, depois `C2`, depois `ZZZZZZZZ`; então as respostas
mostram, nesta ordem, "Entrada liberada", "Ingresso não confirmado" e "Ingresso inválido para este
evento". A mensagem "Evento cancelado" é coberta em F06-06 (evento cancelado só existe com F06).

**F05-02** (UI). Quando A envia `code=C1` de novo; então "Ingresso já utilizado". Código em minúsculas
(`c1` em minúsculas) é aceito igual.

**F05-03** (UI). Dado em `$E1` dois confirmados a R$ 100,00, depois o preço mudado para R$ 150,00, a
lotação para 3 e um terceiro confirmado; quando A abre a gestão; então o painel mostra Confirmados 3,
Pendentes 0, Check-ins 0 (ou 1 depois de F05-01), Vagas disponíveis 0, Receita R$ 350,00 e
Estornados 0.

**F05-04** (UI). Dado B logado; quando abre `/org/events/$E1` e envia
`POST /org/events/$E1/checkin` com `code=C1`; então as duas respostas são 404 sem nome, números ou
códigos de `$E1`, e o painel de A não muda.

**F05-05** (UI). Dado um ingresso confirmado C3 de um evento de B; quando A faz check-in de C3 em
`$E1`; então "Ingresso inválido para este evento".

**F05-06** (UI). Dado um ingresso pendente em `$E1`; quando A abre a gestão; então Pendentes conta 1 e
Vagas disponíveis desconta esse ingresso.
