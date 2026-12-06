# F04 API de parceiros: spec

PRD: F04. Consome F02 (`findOnSale`, `availableSeats`) e F03 (`purchaseTicket`, `tickets`). Onda 4, em
paralelo com F05: as duas não compartilham módulo novo, só registram rotas em `src/app.js`.

## 1. Objetivo

Expor as três rotas do contrato fixo do brief, com o mesmo serviço de compra da vitrine.

## 2. Contrato HTTP (fixo, do brief)

Toda rota: cabeçalho `X-Api-Key` igual a `PARTNER_API_KEY` (padrão `catraca-parceiro-0001`); sem ele ou
diferente, 401 `{"error":"unauthorized"}`. Comparação em tempo constante (`crypto.timingSafeEqual`).

| Rota | Sucesso | Erros |
|---|---|---|
| `GET /api/partner/events` | 200 `[{"id","name","startsAt","priceCents","availableSeats"}]` | 401 |
| `POST /api/partner/events/{eventId}/purchases` corpo `{"buyerEmail","cardNumber"}` | 202 `{"ticketId","code","status":"pending"}` | 401; 422 `invalid_request`; 404 `event_not_available`; 409 `sold_out` |
| `GET /api/partner/tickets/{ticketId}` | 200 `{"ticketId","code","eventId","status","checkedIn"}` | 401; 404 `ticket_not_found` |

- `startsAt` em ISO 8601 com o deslocamento de `America/Sao_Paulo` (`2027-01-15T21:00:00-03:00`).
- Ordem dos erros da compra: chave, corpo, evento, vaga. JSON mal formado também é 422
  `invalid_request` (tratador de erro do `express.json` só no prefixo `/api/partner`).
- Compra da API: `channel = 'api'`, `user_id` nulo, `buyer_email` do corpo.
- A consulta de ingresso vale para qualquer canal.

## 3. Módulos

`src/routes/partner.js` (router montado em `/api/partner`), `src/partnerAuth.js` (middleware da chave).

## 4. Testing Strategy (`test/partner.test.js`)

| Critério | Teste |
|---|---|
| F04-CA01 | `tres_rotas_respondem_401_sem_chave_e_com_chave_errada` |
| F04-CA02, X-F04-F02-01 | `lista_so_publicados_com_vagas_e_preco_atual` |
| F04-CA03 | `compra_responde_202_pending`, `erros_da_compra_na_ordem_do_contrato` |
| F04-CA04 | `consulta_ingresso_e_404_quando_nao_existe` |
| X-F04-F03-01 | `compra_api_0001_confirma`, `compra_api_0004_recusa_e_libera` |
| X-F04-F03-02 | `trinta_compras_api_simultaneas_dao_5_202_e_25_409` (2 rodadas), `api_esgota_e_vitrine_mostra_esgotado` |
