# F01 Fundação: spec

PRD: `docs/prd/PRD.md`, F01. Decisões de stack: `docs/arquitetura.md`.

## 1. Objetivo

Dar ao projeto um ambiente que sobe, derruba e se verifica com um comando cada, e as contas com
controle de acesso por papel que todas as outras features consomem.

## 2. Escopo

Dentro: `compose.yaml`, `Dockerfile`, `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`,
migração do banco inteiro (inclusive `events` e `tickets`, modelados aqui para que a migração seja
uma só), seed, cadastro, login, logout, middlewares de papel, layout HTML e `/health`.
Fora: telas de evento, compra, API de parceiros.

## 3. Contratos internos (o que F01 fornece)

| Módulo | Exporta |
|---|---|
| `src/db.js` | `pool`, `query(sql, params)`, `tx(fn)` (transação com `BEGIN/COMMIT/ROLLBACK`), `migrate()` |
| `src/seed.js` | `seed()` idempotente (`ON CONFLICT (email) DO NOTHING`) |
| `src/auth.js` | `hashPassword`, `verifyPassword` (scrypt), `loadSession` (middleware, preenche `req.user`), `requireOrganizer`, `requireParticipant`, rotas `/signup`, `/login`, `/logout` |
| `src/views.js` | `page(req, title, body)`, `esc(s)`, `money(cents)` (`R$ 1.234,56`), `dateTime(d)` |
| `src/app.js` | `createApp()` (Express sem `listen`, usado pelos testes) |
| `src/server.js` | migra, semeia, inicia o laço do gateway (F03) e escuta em `PORT` (3000) |

Comportamento de acesso:

- `requireOrganizer`: visitante vai para `/login?next=...` (302); participante recebe 403 com
  "Acesso restrito a organizadores".
- `requireParticipant`: visitante vai para `/login` (302); organizador recebe 403.
- Login errado: "E-mail ou senha inválidos", sem distinguir o caso.

## 4. Modelo de dados

O de `docs/arquitetura.md`. Migração idempotente (`CREATE TABLE IF NOT EXISTS`).

## 5. Harness

- `scripts/up.sh`: `docker compose up -d --build --wait`, depois espera `GET /health` 200.
- `scripts/down.sh`: `docker compose down --remove-orphans` (mantém o volume do banco; a seed é
  idempotente). `down.sh --volumes` apaga também os dados.
- `scripts/gates.sh`: `node --check` em todo `src/` e `test/`, `npm audit --omit=dev
  --audit-level=high` e a suíte `node --test` num projeto compose separado (`catraca-gates`),
  com banco próprio descartável e `GATEWAY_DELAY_SCALE=0.02`. Não interfere no produto no ar.

## 6. Testing Strategy

| Critério | Teste |
|---|---|
| F01-CA04 | a própria execução de `scripts/gates.sh` |
| F01-CA05 | `test/auth.test.js`: `cadastra_participante_entra_e_sai`, `recusa_email_duplicado` |
| F01-CA06 | `test/auth.test.js`: `login_invalido_nao_revela_se_email_existe` |
| F01-CA07 | `test/auth.test.js`: `area_de_organizador_fechada_para_visitante_e_participante` |
| F01-CA02 | `test/seed.test.js`: `seed_roda_duas_vezes_sem_duplicar` |

F01-CA01 e F01-CA03 são verificados pelo avaliador por fora (subida e descida reais).

## 7. Riscos

- Porta 3000 ocupada na máquina do avaliador: documentado no README (`PORT` no `.env`).
