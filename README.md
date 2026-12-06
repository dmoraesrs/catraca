# Catraca

Ingressos para eventos pequenos (shows em bar, workshops, meetups), MVP construído em modo agente a
partir do brief da fundadora: PRD com features conectadas, spec, plano e contrato por feature,
implementação por ondas (uma delas em paralelo) e cada feature aprovada por um avaliador que não foi
quem a implementou.

## Como rodar

Pré-requisitos: Linux ou macOS com Docker (Compose v2), Git e Node.js LTS. A porta 3000 precisa
estar livre (para usar outra: `PORT=3100 ./scripts/up.sh`).

| Para | Comando |
|---|---|
| Subir tudo (banco, aplicação e seed) | `./scripts/up.sh` |
| Derrubar tudo o que a subida iniciou | `./scripts/down.sh` (com `--volumes`, apaga também os dados) |
| Rodar os gates (sintaxe, `npm audit` e testes automatizados) | `./scripts/gates.sh` |

A subida não precisa de `.env` nem de chave de pagamento: o modo padrão usa o gateway simulado com os
tempos do brief. Os gates sobem um banco descartável num projeto compose separado (`catraca-gates`) e
não interferem no produto no ar.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`) | http://localhost:3000 (rotas em `/api/partner/...`) |

## Credenciais (seed)

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `org.a@catraca.test` | `catraca123` |
| Organizador B | `org.b@catraca.test` | `catraca123` |
| Participante | `participante@catraca.test` | `catraca123` |
| Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`) | `catraca-parceiro-0001` | |

São contas de teste local, criadas pela seed a cada subida (idempotente).

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD (features, Consome/Fornece, grafo, ondas, critérios R01 a R13, fora de escopo) | [docs/prd/PRD.md](docs/prd/PRD.md) |
| Arquivo de estado (status e relatório mais recente de cada feature) | [docs/prd/prd_progress.json](docs/prd/prd_progress.json) |
| Porta de entrada dos agentes | [AGENTS.md](AGENTS.md) ([CLAUDE.md](CLAUDE.md) aponta para ele) |
| Decisões de stack e modelo de dados | [docs/arquitetura.md](docs/arquitetura.md) |
| Convenções dos contratos | [docs/features/README.md](docs/features/README.md) |
| F01 Fundação | [docs/features/F01-fundacao/](docs/features/F01-fundacao/) |
| F02 Eventos do organizador | [docs/features/F02-eventos/](docs/features/F02-eventos/) |
| F03 Vitrine, compra e gateway | [docs/features/F03-compra/](docs/features/F03-compra/) |
| F04 API de parceiros | [docs/features/F04-api-parceiros/](docs/features/F04-api-parceiros/) |
| F05 Check-in e painel | [docs/features/F05-checkin-painel/](docs/features/F05-checkin-painel/) |
| F06 Cancelamento | [docs/features/F06-cancelamento/](docs/features/F06-cancelamento/) |

Cada pasta de feature tem `spec.md`, `plan.md`, `contract.md` e os `eval-report-<timestamp>.md`.

### PRs

| PR | Feature | Onda |
|---|---|---|
| [#1](https://github.com/dmoraesrs/catraca/pull/1) | F01 Fundação | 1 |
| [#2](https://github.com/dmoraesrs/catraca/pull/2) | F02 Eventos do organizador | 2 |
| [#3](https://github.com/dmoraesrs/catraca/pull/3) | F03 Vitrine, compra e gateway | 3 |
| [#4](https://github.com/dmoraesrs/catraca/pull/4) | **F04 API de parceiros** | **4, em paralelo** |
| [#5](https://github.com/dmoraesrs/catraca/pull/5) | **F05 Check-in e painel** | **4, em paralelo** |
| [#6](https://github.com/dmoraesrs/catraca/pull/6) | F06 Cancelamento | 5 |

**Onda paralela (PRs #4 e #5).** F04 e F05 foram implementadas ao mesmo tempo por dois subagentes
implementadores do Claude Code, cada um na sua worktree e branch (`feat/F04-api-parceiros` e
`feat/F05-checkin-painel`), a partir da mesma `main`. Na lista de commits dos PRs, o primeiro commit
de cada um (13:49:45Z e 13:49:55Z) é anterior ao último commit do outro. As duas features
registraram rotas na mesma linha de `src/routes.js`; o conflito apareceu ao integrar a F05 depois do
merge da F04 e foi resolvido no commit `c1a953b`, que foi o commit avaliado da F05.

**Ciclo de correção.** A primeira avaliação da F02 ficou indeterminada em dois itens: o contrato
pedia que o avaliador escrevesse no banco, e isso não deve acontecer. O contrato foi corrigido para
verificar esses itens pelos testes nomeados dos gates e pela interface (F03-12), e a segunda avaliação,
num relatório novo, aprovou tudo. Os dois relatórios estão na pasta da F02.

## Decisões

**Stack.** Node.js 24 + Express 4, HTML gerado no servidor e PostgreSQL 17, tudo em `docker compose`.
A máquina do avaliador só garante Docker e Node LTS; Node no container evita qualquer outro runtime, e
HTML de servidor com formulários dispensa build de frontend (nenhum critério avalia design). O
PostgreSQL entrou por causa de R07: a trava de linha (`SELECT ... FOR UPDATE`) é a garantia de lotação.
Detalhes em [docs/arquitetura.md](docs/arquitetura.md).

**R07 sob concorrência.** A compra (vitrine e API usam o mesmo `purchaseTicket`) roda numa transação
que trava a linha do evento com `SELECT ... FOR UPDATE`, conta pendentes + confirmados e só então
insere o ingresso. Compras simultâneas do mesmo evento entram uma de cada vez; a 6ª encontra a
contagem em 5 e recebe `sold_out`. A redução de lotação usa a mesma trava, então também não passa por
baixo das vagas ocupadas. A prova: o teste `trinta_compras_simultaneas_criam_exatamente_cinco` (3
rodadas, eventos novos) e o teste HTTP da API com 30 requisições simultâneas em 2 rodadas, nos gates;
os avaliadores de F04 e o fluxo final repetiram a rajada do passo 15 do brief com `xargs -P 30`.

**Resposta assíncrona do gateway.** Na compra, o gateway simulado decide pelo final do cartão o
resultado e o instante da resposta (`gateway_outcome` e `gateway_due_at`, gravados no ingresso) e a
compra responde na hora com `pending`. Um laço no próprio processo, a cada 250 ms, aplica as respostas
vencidas num único `UPDATE ... WHERE status = 'pending' AND gateway_due_at <= now()`. Como só toca
pendentes, resposta que chega depois do cancelamento não muda nada (R11), e como o estado está no banco,
reiniciar o app não perde respostas. Os atrasos rápidos ficam entre 2 e 4,5 s (dentro dos 2 a 5 s do
brief, com folga para "confirmado em até 5 s"); os lentos entre 30 e 40 s. `GATEWAY_DELAY_SCALE`
encurta os atrasos só nos testes automatizados.

**Avaliação isolada do implementador.** Cada feature foi avaliada por um subagente novo do Claude Code
(Claude Opus 5.5), de contexto vazio, que recebeu só o caminho do contrato, das convenções e do
`AGENTS.md`, com instrução de não ler `src/` nem `test/` para decidir. Ele clona o repositório no
commit avaliado, sobe o ambiente no modo padrão, roda os gates, exercita cada item por fora (curl com
cookie, API, banco) e grava um `eval-report` novo com data, commit, ferramenta, modelo e evidência por
item. O implementador só commita o relatório sem alterá-lo; item reprovado volta para correção e para
uma avaliação nova, que gera outro relatório.

## Fluxo do avaliador contra a main

Depois do último merge, o fluxo público do enunciado (passos 1 a 17) foi rodado contra a `main`, a
partir de um clone limpo do GitHub, no modo padrão do gateway. O registro está em
[docs/fluxo-avaliador-main.md](docs/fluxo-avaliador-main.md). A rajada do passo 15 foi repetida em
mais 8 eventos novos, todas com exatamente 5 respostas 202 e 25 respostas 409.

Consumo medido em uso (`docker stats`, depois do fluxo): app cerca de 22 MiB e banco cerca de 22 MiB,
com limite de 256 MiB por container no `compose.yaml`.

## Regras de entrega

- Um projeto por repositório; tudo na `main`.
- Os PRs da onda paralela continuam visíveis no GitHub (as branches podem ser apagadas depois do merge).
- Relatório de avaliação nunca é alterado depois do commit que o criou:
  `git log --format="%h %ad" --date=iso -- docs/features/<feature>/eval-report-<ts>.md` mostra um único commit.
