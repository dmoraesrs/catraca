# F06 Cancelamento de evento: spec

PRD: F06. Consome F02 (status, edição, publicação), F03 (`tickets`, laço do gateway), F04 (listagem e
compra da API) e F05 (check-in e painel). Onda 5.

## 1. Objetivo

Cancelar um evento publicado de forma irreversível, com os ingressos estornados ou cancelados na hora e
nenhuma resposta tardia do gateway mudando o resultado.

## 2. Comportamento

`POST /org/events/:id/cancel` (`requireOrganizer`, `loadOwnedEvent`). Numa transação:

```sql
SELECT * FROM events WHERE id = $1 FOR UPDATE;            -- só segue se status = 'published'
UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1;
UPDATE tickets SET status = 'refunded'  WHERE event_id = $1 AND status = 'confirmed';
UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending';
```

- A transição é imediata (bem dentro dos 10 s de R11).
- Resposta tardia do gateway: o laço de F03 só altera `status = 'pending'`; depois do cancelamento não
  há pendente, então nada muda. A trava `FOR UPDATE` no evento e o `UPDATE` atômico do laço não deixam
  janela em que um pendente vire confirmado depois de lido como pendente pelo cancelamento: os dois são
  `UPDATE`s com condição no status, serializados pela trava de linha do ingresso.
- Rascunho ou evento já cancelado: 409 com "Só evento publicado pode ser cancelado".
- Evento cancelado: a página de gestão mostra "Evento cancelado" no topo, sem formulário de edição, sem
  "Publicar" e sem "Cancelar evento"; no lugar do campo de check-in aparece "Evento cancelado". Envio
  direto de edição ou publicação responde 409 com "Evento cancelado não pode ser alterado".
- Vitrine, listagem e compra da API já filtram `status = 'published'` (F02, F03, F04); vagas
  disponíveis de evento cancelado são zero (F02).

## 3. Módulos

`src/cancel.js` (rota e transação), seção "Cancelar evento" em `managePageSections`, guarda em
`updateEvent` e `publishEvent` para `cancelled`.

## 4. Testing Strategy (`test/cancel.test.js`)

| Critério | Teste |
|---|---|
| F06-CA01 | `so_publicado_pode_ser_cancelado`, `cancelamento_e_irreversivel` |
| F06-CA02 | `confirmados_estornados_e_pendentes_cancelados` |
| X-F06-F02-01 | `evento_cancelado_nao_edita_nem_republica` |
| X-F06-F03-01 | `resposta_tardia_do_gateway_nao_muda_cancelado` (escala de atraso pequena) |
| X-F06-F04-01 | `cancelado_some_da_api_e_compra_da_404` |
| X-F06-F05-01, X-F06-F04-F05-01 | `painel_e_checkin_depois_do_cancelamento` |
