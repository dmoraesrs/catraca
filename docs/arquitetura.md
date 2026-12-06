# Arquitetura e decisões de stack

Decisões que valem para todas as features. Mudar uma delas exige atualizar este arquivo no mesmo PR.

## Stack

| Peça | Escolha | Por quê |
|---|---|---|
| Runtime | Node.js 24 LTS | a máquina do avaliador tem Node LTS; nada além disso no host |
| HTTP | Express 4.21 | maduro, poucas dependências, cobre HTML e JSON |
| Interface | HTML gerado no servidor (template literals), formulários `POST` | sem build de frontend; nenhum critério avalia design |
| Banco | PostgreSQL 17 em container | `SELECT ... FOR UPDATE` dá a garantia de lotação sob concorrência (R07) |
| Driver | `pg` 8 (JavaScript puro) | instala com `--ignore-scripts`, sem compilação nativa |
| Testes | `node:test` + `fetch` nativo | sem dependência de teste extra |
| Execução | `docker compose` com `db` e `app` | um comando sobe tudo; o host só precisa de Docker (e Node para os gates) |

## Endereços e portas

- Produto (`$WEB`) e API de parceiros (`$API`): `http://localhost:3000`.
- Postgres: só na rede do compose para o `app`; publicado em `127.0.0.1:55432` para os gates.

## Modelo de dados (dono: F02, consumido por todas)

- `users(id, name, email unique, password_hash, role in ('organizer','participant'))`
- `sessions(token, user_id, created_at)`
- `events(id 'evt_...', organizer_id, name, starts_at timestamptz, venue, capacity int >= 1,
  price_cents int > 0, status in ('draft','published','cancelled'), cancelled_at)`
- `tickets(id 'tkt_...', event_id, code unique (8 caracteres A-Z0-9), channel in ('web','api'),
  user_id null, buyer_email, price_cents, status in ('pending','confirmed','declined','cancelled','refunded'),
  gateway_outcome in ('approve','decline'), gateway_due_at timestamptz, checked_in_at, created_at)`

## Regras de implementação

- **Lotação (R07):** a compra roda numa transação que trava a linha do evento
  (`SELECT ... FROM events WHERE id = $1 FOR UPDATE`), conta pendentes + confirmados e só então
  insere o ingresso. Reduzir a lotação usa o mesmo travamento.
- **Gateway (R06, R08):** a compra decide `gateway_outcome` e `gateway_due_at` pelo final do cartão
  (tabela do brief) e responde na hora. Um laço no próprio processo (a cada 250 ms) aplica os
  vencidos com `UPDATE tickets SET status = ... WHERE id = $1 AND status = 'pending'`: resposta que
  chega depois de um cancelamento não muda nada. O atraso é multiplicado por `GATEWAY_DELAY_SCALE`
  (padrão `1`; só os testes usam valor menor). Como o estado fica no banco, um reinício não perde
  respostas pendentes.
- **Cancelamento (R11):** uma transação muda o evento para `cancelled` e os ingressos
  (`confirmed` para `refunded`, `pending` para `cancelled`) na hora, bem dentro dos 10 s.
- **Acesso (R13):** toda rota de `/org` passa por `requireOrganizer` e carrega o evento com
  `loadOwnedEvent`, que responde 404 sem dados quando o evento é de outro organizador.
- **IDs e códigos:** `evt_` e `tkt_` seguidos de 10 caracteres aleatórios; código de ingresso com 8
  caracteres de `A-Z0-9`, gerado com `crypto.randomInt` e garantido único pelo banco.
- **Senhas:** `crypto.scrypt` com sal por usuário. **Sessão:** token aleatório em cookie
  `httpOnly`, guardado na tabela `sessions`.
- **Datas:** gravadas em UTC; formulários e telas em `America/Sao_Paulo`.
- **Dinheiro:** sempre em centavos (inteiro); a tela mostra `R$ 1.234,56`.
