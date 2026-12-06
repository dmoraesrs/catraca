# Fluxo do avaliador contra a main

- Data: 2026-12-06 (UTC 14:12)
- Commit: `cf7a870` (merge do PR #6), clone limpo de https://github.com/dmoraesrs/catraca
- Modo padrão do gateway (sem `GATEWAY_DELAY_SCALE`), subida com `./scripts/up.sh`
- Executado por: Claude Code (Claude Opus 5.5), com um script que segue os passos 2 a 16 do enunciado via curl

## Passos 2 a 16

```text
Passo 2
  OK    E1 criado como rascunho (evt_f9vf82nktt)
  OK    vitrine deslogada sem E1
  OK    API não lista E1
Passo 3
  OK    data de ontem rejeitada
Passo 4
  OK    vitrine mostra E1
  OK    API: availableSeats 2 e priceCents 10000
Passo 5
  OK    Meus ingressos: pendente
  OK    confirmado em até 5 s (desde a compra)
  OK    código C1 (YBW7URYT) e evento em Meus ingressos
Passo 6
  OK    202 pending
  OK    availableSeats 0
Passo 7
  OK    compra 0001 responde 409 sold_out
  OK    vitrine mostra Ingressos esgotados ao participante
  OK    ainda antes de 30 s do passo 6
Passo 8 (espera até 45 s do passo 6)
  OK    T2 declined
  OK    availableSeats 1
  OK    T3 confirmed em até 5 s
Passo 9
  OK    reduzir lotação para 1 rejeitado
  OK    preço 150 e lotação 3 aceitos
    painel: confirmed=3 pending=0 checkins=0 available=0 revenue=R$ 350,00 refunded=0
  OK    painel E1 = 3/0/0/0/R$ 350,00/0
Passo 10
  OK    C1 Entrada liberada
  OK    C1 de novo: Ingresso já utilizado
  OK    C2: Ingresso não confirmado
  OK    ZZZZZZZZ: Ingresso inválido para este evento
  OK    painel Check-ins 1
Passo 11
  OK    lista de B sem E1
  OK    B no endereço de E1 não vê dados
  OK    E2 na API
  OK    participante da seed no endereço de E1 não vê dados
  OK    visitante no endereço de E1 não vê dados
  OK    C3 no check-in de E1: inválido
Passo 12
  OK    T6 confirmed antes do cancelamento
  OK    cancelado antes de 30 s de T5
Passo 13
  OK    E3 fora da vitrine
  OK    E3 fora da API
  OK    compra E3: 404 event_not_available
  OK    T6 refunded e T5 cancelled em até 10 s
  OK    gestão de E3 sem edição
Passo 14 (espera até 45 s de T5)
  OK    T5 continua cancelled
  OK    C6: Evento cancelado
    painel: confirmed=0 pending=0 checkins=0 available=0 revenue=R$ 0,00 refunded=1
  OK    painel E3 = 0/0/0/0/R$ 0,00/1
Passo 15
    E4:  5 202; 25 409;
  OK    E4: 5 x 202 e 25 x 409
  OK    E4: painel Confirmados 5 e Vagas 0 em até 10 s
    E5:  5 202; 25 409;
  OK    E5: 5 x 202 e 25 x 409
  OK    E5: painel Confirmados 5 e Vagas 0 em até 10 s
Passo 16
  OK    401 GET events ()
  OK    401 POST purchases ()
  OK    401 GET tickets ()
  OK    401 GET events (-H X-Api-Key:errada)
  OK    401 POST purchases (-H X-Api-Key:errada)
  OK    401 GET tickets (-H X-Api-Key:errada)
  OK    cardNumber 123: 422 invalid_request
  OK    ticket inexistente: 404 ticket_not_found
FALHAS: 0
```

Uma primeira execução acusou 2 falhas que eram do próprio script (aspas aninhadas na checagem do passo 5 e do passo 16). Conferidas à mão, as duas passaram: confirmação em 2,75 a 4,39 s em três compras e `422 {"error":"invalid_request"}` para o cartão `123`. O script foi corrigido e o fluxo foi rodado de novo do zero (banco limpo), com o resultado acima.

## Rajadas extras do passo 15

```text
rodada 1:  5 202; 25 409;
rodada 2:  5 202; 25 409;
rodada 3:  5 202; 25 409;
rodada 4:  5 202; 25 409;
rodada 5:  5 202; 25 409;
rodada 6:  5 202; 25 409;
rodada 7:  5 202; 25 409;
rodada 8:  5 202; 25 409;
```

## Passo 17

```text
found 0 vulnerabilities
ℹ tests 50
ℹ pass 50
ℹ fail 0
Gates aprovados.
down.sh: porta 3000 fechada (curl rc=7), 0 containers do projeto catraca
up.sh de novo: org.a 302 /org/events, org.b 302 /org/events, participante 302 /
```
