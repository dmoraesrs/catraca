# PRD: Catraca, ingressos para eventos pequenos

Versão: 1.0
Data: 2026-12-06
Fonte: brief da fundadora (regras R01 a R13, status do ingresso, gateway simulado e contrato fixo
da API de parceiros), reproduzido no enunciado do desafio.

## 1. Resumo executivo

A Catraca vende ingressos para eventos pequenos (shows em bar, workshops, meetups). O MVP tem
quatro públicos: o visitante vê a vitrine; o participante cria conta, compra e vê os próprios
ingressos; o organizador (conta da seed) cria, publica, opera e cancela os próprios eventos; o
parceiro vende pela API com chave. O produto precisa que as regras valham **quando as features se
encontram**: evento cancelado não deixa ninguém entrar, estorno não conta como receita e a
lotação não estoura nem com compras simultâneas.

## 2. Problema e oportunidade

A primeira tentativa entregou features que funcionavam sozinhas e quebravam juntas: evento
cancelado continuava liberando entrada, o painel somava estorno como receita e um show de 100
lugares vendeu 112 ingressos num pico. Cada agente dava a sua parte como pronta. Este PRD amarra as
features pelo que cada uma fornece e consome, e por critérios cross-feature que provam que o que uma
fornece chega e funciona na que consome.

## 3. Público-alvo

| Papel | Como entra | O que faz |
|---|---|---|
| Visitante | sem login | vê a vitrine |
| Participante | cria a própria conta (nome, e-mail, senha) | entra, sai, compra e vê "Meus ingressos" |
| Organizador | conta da seed (não se cadastra pelo produto) | cria, edita, publica, cancela, faz check-in e vê o painel dos próprios eventos |
| Parceiro | chave `X-Api-Key` | lista eventos à venda, compra e consulta ingressos pela API |

## 4. Objetivos

| Objetivo | Métrica | Meta |
|---|---|---|
| Lotação nunca estoura | vagas ocupadas / lotação após rajada de 30 compras simultâneas em evento de 5 lugares | exatamente 5 respostas 202 e 25 respostas 409, em toda rodada |
| Cancelamento consistente | tempo até confirmados virarem estornados e pendentes virarem cancelados | no máximo 10 s, e nenhuma resposta tardia do gateway muda o status |
| Painel confiável | números do painel contra o estado dos ingressos | 100 % de coincidência no fluxo do avaliador |
| Ambiente reproduzível | passos para subir a partir de um clone limpo | 1 comando |

## 5. Histórias de usuário

- Como organizador, quero criar um evento como rascunho e publicá-lo quando estiver pronto, para
  que só eventos prontos apareçam à venda.
- Como participante, quero comprar um ingresso e ver o status e o código em "Meus ingressos".
- Como parceiro, quero listar eventos à venda, comprar e consultar ingressos pela API.
- Como organizador, quero fazer o check-in pelo código e ver o painel do evento.
- Como organizador, quero cancelar um evento e ter os ingressos estornados ou cancelados
  automaticamente.

## 6. Funcionalidades

Convenção dos critérios: `Fnn-CAkk` é critério da feature; `X-Fnn-Fmm-kk` é critério
cross-feature da dependência `Fnn consome Fmm` e fica listado na feature consumidora.

### F01 Fundação: harness, banco, contas e acesso

Descrição: ambiente que sobe com um comando (banco, aplicação e seed), derruba com outro e roda os
gates; contas de participante (cadastro, login, logout), login de organizador (seed) e controle de
acesso por papel.

- **Fornece:**
  - `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` e a seed idempotente;
  - tabela `users` (papel `organizer` ou `participant`) e sessões por cookie;
  - middlewares `requireOrganizer` e `requireParticipant` (área de organizador fechada para
    participante e visitante);
  - layout HTML comum e o endereço `$WEB` (`http://localhost:3000`).
- **Consome:** nada.

Critérios de aceite:

- F01-CA01: em um clone limpo, `./scripts/up.sh` deixa o produto respondendo em
  `http://localhost:3000` com a seed carregada (2 organizadores e 1 participante), sem outro passo.
- F01-CA02: rodar `./scripts/up.sh` de novo, com ou sem `./scripts/down.sh` antes, termina sem
  erro e não duplica as contas da seed.
- F01-CA03: `./scripts/down.sh` encerra tudo o que a subida iniciou: nenhum container do projeto
  rodando e a porta 3000 sem resposta.
- F01-CA04: `./scripts/gates.sh` roda testes automatizados e termina com código 0.
- F01-CA05: um visitante cria conta de participante com nome, e-mail e senha, entra e sai; e-mail
  já cadastrado é recusado com mensagem.
- F01-CA06: login com senha errada é recusado sem revelar se o e-mail existe.
- F01-CA07 (R13): participante logado e visitante que abrem `/org/events` não acessam a área de
  organizador (visitante vai para o login; participante recebe 403).

### F02 Eventos do organizador

Descrição: o organizador cria, edita e publica os próprios eventos e opera cada um numa página de
gestão com endereço próprio. Define o modelo de evento e de ingresso e o cálculo de vagas.

- **Fornece:**
  - tabelas `events` (status `draft`, `published` ou `cancelled`) e `tickets` (status `pending`,
    `confirmed`, `declined`, `cancelled`, `refunded`; `checked_in_at`; `price_cents` gravado na
    compra);
  - módulo de vagas: `occupiedSeats` (pendentes + confirmados) e `availableSeats` (lotação menos
    ocupadas, zero em evento cancelado);
  - consulta de eventos à venda (`published` e não cancelados);
  - página de gestão `/org/events/:id`, com pontos de extensão para check-in, painel e
    cancelamento;
  - verificação de dono do evento (`loadOwnedEvent`).
- **Consome:** F01 (sessão, `requireOrganizer`, layout).

Critérios de aceite:

- F02-CA01 (R01): criar evento sem nome, local, data, com lotação menor que 1 ou preço menor ou
  igual a zero é recusado com mensagem; com todos os campos válidos, é criado.
- F02-CA02 (R01): data de início no passado é recusada ao criar e ao editar.
- F02-CA03 (R02): evento criado nasce como rascunho; publicar muda para publicado.
- F02-CA04 (R04): cada evento tem página de gestão em `/org/events/:id`, onde o organizador edita
  e publica.
- F02-CA05 (R03): aumentar a lotação é aceito; reduzir para menos que as vagas ocupadas é
  recusado com mensagem.
- F02-CA06 (R13): a lista `/org/events` mostra só os eventos do organizador logado; abrir
  `/org/events/:id` de evento de outro organizador responde 404 sem nenhum dado do evento.
- X-F02-F01-01 (R13): o organizador da seed entra pelo login de F01 e chega à página de gestão
  do próprio evento; participante logado (F01) que abre a página de gestão recebe 403.

### F03 Vitrine, compra e gateway de pagamento

Descrição: vitrine pública, compra de um ingresso pelo participante com reserva atômica de vaga,
gateway simulado com resposta assíncrona e "Meus ingressos".

- **Fornece:**
  - serviço `purchaseTicket({eventId, channel, userId?, buyerEmail, cardNumber})` que valida o
    cartão (16 dígitos), reserva a vaga de forma atômica e devolve o ingresso pendente com código
    único, ou os erros `invalid_request`, `event_not_available` e `sold_out`;
  - processador do gateway: decide a resposta pelo final do cartão (tabela do brief) e aplica
    `confirmed` ou `declined` **só se o ingresso ainda estiver pendente**;
  - vitrine `/` e "Meus ingressos" `/me/tickets`.
- **Consome:** F01 (contas, sessão, `requireParticipant`), F02 (eventos à venda, `availableSeats`,
  `tickets`).

Critérios de aceite:

- F03-CA01 (R06): a compra pela vitrine nasce pendente e é respondida sem esperar o gateway.
- F03-CA02 (R08): com o cartão final 0001, o ingresso fica confirmado em até 5 s; com o final
  0002, fica recusado e a vaga é liberada.
- F03-CA03 (R05, R06, R08): ingresso pendente ocupa vaga até a resposta do gateway (cartão final
  0004 mantém a vaga ocupada por pelo menos 30 s e depois a libera ao recusar).
- F03-CA04 (R07): sem vaga disponível, a vitrine exibe "Ingressos esgotados" no lugar da compra e
  como resposta a uma tentativa de compra.
- F03-CA05 (R07): 30 chamadas simultâneas a `purchaseTicket` num evento de lotação 5 criam
  exatamente 5 ingressos, em várias rodadas.
- F03-CA06 (R09): em "Meus ingressos", o participante vê evento, status (rótulo em português) e
  código de cada ingresso que comprou, e não vê os de outra pessoa; códigos são únicos.
- F03-CA07: cartão sem 16 dígitos é recusado antes de criar o ingresso.
- X-F03-F01-01: uma conta de participante criada pelo cadastro de F01 compra na vitrine e vê o
  ingresso em "Meus ingressos"; visitante que tenta comprar é levado ao login.
- X-F03-F02-01 (R02): evento em rascunho (F02) não aparece na vitrine e recusa compra; depois de
  publicado, aparece com as vagas disponíveis de R05.
- X-F03-F02-02 (R03, R12): mudar o preço em F02 vale só para compras feitas depois:
  `price_cents` do ingresso antigo não muda.
- X-F03-F02-03 (R03, R05): com um ingresso pendente comprado em F03, reduzir a lotação em F02 para
  menos que as vagas ocupadas é recusado.

### F04 API de parceiros

Descrição: as três rotas do contrato fixo, autenticadas por `X-Api-Key`, usando o mesmo serviço de
compra da vitrine.

- **Fornece:** `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`,
  `GET /api/partner/tickets/{ticketId}` em `$API` (`http://localhost:3000`).
- **Consome:** F02 (eventos à venda, `availableSeats`), F03 (`purchaseTicket`, ingressos e
  gateway).

Critérios de aceite:

- F04-CA01: sem `X-Api-Key` ou com chave inválida, as três rotas respondem 401
  `{"error":"unauthorized"}`.
- F04-CA02: `GET /api/partner/events` responde 200 com `id`, `name`, `startsAt`, `priceCents` e
  `availableSeats` de cada evento à venda.
- F04-CA03: a compra responde 202 `{"ticketId", "code", "status": "pending"}`; os erros seguem a
  ordem: corpo inválido 422 `invalid_request`, evento inexistente, em rascunho ou cancelado 404
  `event_not_available`, falta de vaga 409 `sold_out`.
- F04-CA04: `GET /api/partner/tickets/{ticketId}` responde 200 com `ticketId`, `code`, `eventId`,
  `status` e `checkedIn`; ingresso inexistente responde 404 `ticket_not_found`.
- X-F04-F02-01 (R02, R05): a listagem traz só eventos publicados e não cancelados de F02, com
  `availableSeats` igual a R05 e `priceCents` igual ao preço atual.
- X-F04-F03-01 (R06, R08): compra pela API com cartão final 0001 é consultada como `confirmed` em
  até 5 s; com final 0004 fica `pending` e depois `declined`, liberando a vaga.
- X-F04-F03-02 (R07): vitrine e API dividem a mesma lotação: depois que a API esgota um evento, a
  vitrine exibe "Ingressos esgotados"; 30 compras simultâneas pela API num evento de lotação 5
  resultam em exatamente 5 respostas 202 e 25 respostas 409, em duas rodadas.

### F05 Check-in e painel

Descrição: na página de gestão, o check-in pelo código, com a mensagem da primeira situação
verdadeira de R10, e o painel do evento de R12.

- **Fornece:** formulário de check-in e painel na página de gestão (`/org/events/:id`).
- **Consome:** F01 (sessão de organizador), F02 (página de gestão, dono do evento, status do
  evento, `availableSeats`), F03 (ingressos, `price_cents`, status).

Critérios de aceite:

- F05-CA01 (R10): o check-in exibe exatamente, pela ordem: "Ingresso inválido para este evento",
  "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada".
- F05-CA02 (R10): o check-in liberado grava o horário, e o mesmo código de novo resulta em
  "Ingresso já utilizado".
- F05-CA03 (R12): o painel mostra Confirmados (inclusive os que passaram pelo check-in),
  Pendentes, Check-ins, Vagas disponíveis (R05), Receita (soma de `price_cents` dos confirmados) e
  Estornados.
- X-F05-F01-01 (R13): organizador B não vê o painel nem faz check-in no evento do organizador A
  (resposta 404 sem dados).
- X-F05-F02-01 (R10): código de ingresso de outro evento resulta em "Ingresso inválido para este
  evento".
- X-F05-F03-01 (R03, R12): com compras confirmadas antes e depois de uma mudança de preço, a
  Receita soma o preço vigente em cada compra (2 x R$ 100,00 + 1 x R$ 150,00 = R$ 350,00); um
  ingresso pendente aparece em Pendentes e resulta em "Ingresso não confirmado".

### F06 Cancelamento de evento

Descrição: o organizador cancela um evento publicado, de forma irreversível; ingressos são
estornados ou cancelados e respostas tardias do gateway são ignoradas.

- **Fornece:** ação "Cancelar evento" na página de gestão e a transição dos ingressos.
- **Consome:** F02 (status do evento, edição e publicação), F03 (ingressos e processador do
  gateway), F04 (API de parceiros), F05 (check-in e painel).

Critérios de aceite:

- F06-CA01 (R11): só evento publicado pode ser cancelado; o cancelamento é irreversível.
- F06-CA02 (R11): em até 10 s após cancelar, ingressos confirmados ficam estornados e pendentes
  ficam cancelados.
- X-F06-F02-01 (R11, R02): evento cancelado sai da vitrine e não pode ser editado nem republicado
  (a página de gestão não oferece edição e o envio direto é recusado).
- X-F06-F03-01 (R11, R08): resposta do gateway que chega depois do cancelamento (cartão final
  0003, 30 a 40 s) não muda o status do ingresso cancelado; a vitrine recusa compra do evento
  cancelado.
- X-F06-F04-01 (R11): depois do cancelamento, a listagem da API não traz o evento, a compra
  responde 404 `event_not_available` e a consulta de ingresso mostra `refunded` e `cancelled`.
- X-F06-F05-01 (R10, R11, R12): depois do cancelamento, o check-in de um código confirmado do
  evento exibe "Evento cancelado" (ou a mensagem no lugar do campo) e o painel mostra
  Confirmados 0, Pendentes 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados igual aos
  confirmados de antes.
- X-F06-F04-F05-01 (R12): compras feitas pela API aparecem no painel, passam pelo check-in e são
  estornadas no cancelamento como as da vitrine.

## 7. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto (contas vêm da seed).
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo
  participante.
- Atualização em tempo real (recarregar a página basta).
- Fuso horário além de um fixo (`America/Sao_Paulo`).
- Recuperação de senha e edição de perfil.

## 8. Grafo de dependências

```mermaid
graph LR
  F01[F01 Fundação] --> F02[F02 Eventos]
  F01 --> F03[F03 Vitrine e compra]
  F02 --> F03
  F02 --> F04[F04 API de parceiros]
  F03 --> F04
  F01 --> F05[F05 Check-in e painel]
  F02 --> F05
  F03 --> F05
  F02 --> F06[F06 Cancelamento]
  F03 --> F06
  F04 --> F06
  F05 --> F06
```

Seta `A --> B`: B consome o que A fornece.

| Dependência (consumidora consome fornecedora) | Critério cross-feature |
|---|---|
| F02 consome F01 | X-F02-F01-01 |
| F03 consome F01 | X-F03-F01-01 |
| F03 consome F02 | X-F03-F02-01, X-F03-F02-02, X-F03-F02-03 |
| F04 consome F02 | X-F04-F02-01 |
| F04 consome F03 | X-F04-F03-01, X-F04-F03-02 |
| F05 consome F01 | X-F05-F01-01 |
| F05 consome F02 | X-F05-F02-01 |
| F05 consome F03 | X-F05-F03-01 |
| F06 consome F02 | X-F06-F02-01 |
| F06 consome F03 | X-F06-F03-01 |
| F06 consome F04 | X-F06-F04-01, X-F06-F04-F05-01 |
| F06 consome F05 | X-F06-F05-01, X-F06-F04-F05-01 |

### Ondas de execução

| Onda | Features | Execução |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | **F04, F05** | **em paralelo**, uma branch e uma worktree por feature, integradas por PR |
| 5 | F06 | sequencial, depois da onda 4 |

F04 e F05 não dependem uma da outra: as duas consomem só F01, F02 e F03. O que as duas juntas
precisam provar (compras da API no painel e no check-in) fica em X-F06-F04-F05-01, verificado
depois que as duas estão na `main`.

## 9. Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | F02-CA01, F02-CA02 |
| R02 | F02-CA03, X-F03-F02-01, X-F04-F02-01, X-F06-F02-01 |
| R03 | F02-CA05, X-F03-F02-02, X-F03-F02-03, X-F05-F03-01 |
| R04 | F02-CA04 |
| R05 | F03-CA03, X-F03-F02-03, X-F04-F02-01 |
| R06 | F03-CA01, F03-CA03, X-F04-F03-01 |
| R07 | F03-CA04, F03-CA05, X-F04-F03-02 |
| R08 | F03-CA02, F03-CA03, X-F04-F03-01, X-F06-F03-01 |
| R09 | F03-CA06 |
| R10 | F05-CA01, F05-CA02, X-F05-F02-01, X-F06-F05-01 |
| R11 | F06-CA01, F06-CA02, X-F06-F02-01, X-F06-F03-01, X-F06-F04-01, X-F06-F05-01 |
| R12 | F05-CA03, X-F03-F02-02, X-F05-F03-01, X-F06-F05-01, X-F06-F04-F05-01 |
| R13 | F01-CA07, F02-CA06, X-F02-F01-01, X-F05-F01-01 |
