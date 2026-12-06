# F05 Check-in e painel: spec

PRD: F05. Consome F01 (sessão de organizador), F02 (página de gestão, `loadOwnedEvent`,
`availableSeats`, `managePageSections`) e F03 (`tickets`, `price_cents`). Onda 4, em paralelo com F04.

## 1. Objetivo

Na página de gestão, o check-in pelo código com a mensagem de R10 e o painel de R12.

## 2. Check-in

`POST /org/events/:id/checkin` com `code` (atrás de `requireOrganizer` e `loadOwnedEvent`). O código é
normalizado (`trim`, maiúsculas). A primeira condição verdadeira define a mensagem:

1. não existe ingresso com o código **neste evento**: "Ingresso inválido para este evento";
2. evento cancelado: "Evento cancelado";
3. status diferente de `confirmed`: "Ingresso não confirmado";
4. `checked_in_at` preenchido: "Ingresso já utilizado";
5. senão grava `checked_in_at = now()` e mostra "Entrada liberada".

A gravação usa `UPDATE ... WHERE id = $1 AND checked_in_at IS NULL AND status = 'confirmed'`; se
nenhuma linha mudar (corrida), mostra "Ingresso já utilizado". A resposta renderiza a página de gestão
com a mensagem em destaque.

## 3. Painel

Seção da página de gestão, uma consulta agregada:

| Número | Definição |
|---|---|
| Confirmados | `status = 'confirmed'` |
| Pendentes | `status = 'pending'` |
| Check-ins | `status = 'confirmed' AND checked_in_at IS NOT NULL` |
| Vagas disponíveis | `availableSeats(event)` de F02 |
| Receita | `SUM(price_cents) WHERE status = 'confirmed'`, em `R$` |
| Estornados | `status = 'refunded'` |

Cada número fica num elemento com `data-metric` (`confirmed`, `pending`, `checkins`, `available`,
`revenue`, `refunded`) para conferência por `curl`.

## 4. Módulos

`src/checkin.js` (regra pura `checkinMessage(event, ticket)` e a rota), `src/dashboard.js` (consulta e
seção). Os dois se registram em `managePageSections`.

## 5. Testing Strategy (`test/checkin.test.js`, `test/dashboard.test.js`)

| Critério | Teste |
|---|---|
| F05-CA01 | `mensagens_de_r10_na_ordem` (inclui evento cancelado) |
| F05-CA02 | `segundo_checkin_e_ja_utilizado` |
| F05-CA03, X-F05-F03-01 | `painel_conta_cada_status_e_receita_pelo_preco_da_compra` |
| X-F05-F01-01 | `organizador_b_nao_ve_painel_nem_faz_checkin_de_a` |
| X-F05-F02-01 | `codigo_de_outro_evento_e_invalido` |
