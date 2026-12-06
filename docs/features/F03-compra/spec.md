# F03 Vitrine, compra e gateway de pagamento: spec

PRD: F03. Consome F01 (contas, `requireParticipant`) e F02 (eventos à venda, vagas, `tickets`).

## 1. Objetivo

Vender um ingresso por compra sem estourar a lotação, responder sem esperar o gateway e aplicar a
resposta assíncrona do gateway simulado. F03 fornece o serviço de compra que a API de parceiros (F04)
reutiliza.

## 2. Escopo

Dentro: vitrine `/`, compra pela vitrine, `purchaseTicket`, gateway simulado, "Meus ingressos".
Fora: API de parceiros (F04), check-in e painel (F05), cancelamento (F06).

## 3. Contratos internos (o que F03 fornece)

`src/purchase.js`:

```js
purchaseTicket({ eventId, channel: 'web' | 'api', userId, buyerEmail, cardNumber })
// -> { ok: true, ticket: { id, code, status: 'pending', eventId } }
// -> { ok: false, error: 'invalid_request' | 'event_not_available' | 'sold_out' }
```

Ordem: valida e-mail e cartão (`/^\d{16}$/`) antes de tocar no banco; depois, numa transação,
`SELECT * FROM events WHERE id = $1 FOR UPDATE`; evento inexistente, rascunho ou cancelado devolve
`event_not_available`; conta pendentes + confirmados; sem vaga, `sold_out`; senão insere o ingresso
`pending` com `price_cents` do evento naquele momento, código único e a decisão do gateway.

`src/gateway.js`:

| Final do cartão | Resultado | Atraso (modo padrão) |
|---|---|---|
| 0001 | aprova | 2 a 4,5 s |
| 0002 | recusa | 2 a 4,5 s |
| 0003 | aprova | 30 a 40 s |
| 0004 | recusa | 30 a 40 s |
| outro | recusa | 2 a 4,5 s |

O teto de 4,5 s (dentro dos 2 a 5 s do brief) deixa folga para o laço de 250 ms e para "confirmado em até
5 s". `decide(cardNumber)` devolve `{ outcome, delaySeconds }`, multiplicado por `GATEWAY_DELAY_SCALE`.
`startGatewayLoop()` roda a cada 250 ms:

```sql
UPDATE tickets SET status = CASE gateway_outcome WHEN 'approve' THEN 'confirmed' ELSE 'declined' END
WHERE status = 'pending' AND gateway_due_at <= now()
```

O `WHERE status = 'pending'` é a garantia de R11: o que F06 já mudou não volta.

Por que não `setTimeout` por compra: o estado fica no banco, então reiniciar o app não perde
respostas e um único `UPDATE` resolve todas as vencidas.

## 4. Telas

- `/`: cartões dos eventos à venda (nome, data, local, preço, vagas disponíveis). Com vaga: campo
  "Número do cartão" e botão "Comprar" (`POST /events/:id/purchase`). Sem vaga: "Ingressos esgotados".
- `POST /events/:id/purchase`: visitante vai para `/login`; sucesso redireciona para `/me/tickets`;
  `sold_out` responde 409 com "Ingressos esgotados"; cartão inválido 422 com "Número do cartão deve ter
  16 dígitos"; evento indisponível 404 com "Evento indisponível".
- `/me/tickets` (`requireParticipant`): tabela com evento, status (rótulo pt-BR: pendente, confirmado,
  recusado, cancelado, estornado) e código; só ingressos com `user_id` do participante.

## 5. Testing Strategy

| Critério | Teste |
|---|---|
| F03-CA01, F03-CA02 | `test/purchase.test.js`: `compra_nasce_pendente`, `cartao_0001_confirma`, `cartao_0002_recusa_e_libera_vaga` |
| F03-CA03 | `pendente_ocupa_vaga_ate_a_resposta` |
| F03-CA04 | `vitrine_mostra_esgotado_sem_vaga` |
| F03-CA05 | `trinta_compras_simultaneas_criam_exatamente_cinco` (3 rodadas, eventos novos) |
| F03-CA06 | `meus_ingressos_mostra_so_os_proprios` |
| F03-CA07 | `cartao_sem_16_digitos_nao_cria_ingresso` |
| X-F03-F01-01, X-F03-F02-01..03 | `test/purchase.test.js`: `conta_nova_compra_e_ve_ingresso`, `rascunho_fora_da_vitrine`, `preco_novo_nao_muda_ingresso_antigo`, `pendente_bloqueia_reducao_de_lotacao` |

## 6. Riscos

- Pool do `pg` (10 conexões) com 30 compras simultâneas: as que esperam a trava ficam na fila do pool;
  medido no teste de concorrência.
