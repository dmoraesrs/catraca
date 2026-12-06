# F02 Eventos do organizador: spec

PRD: F02. Consome F01 (sessão, `requireOrganizer`, layout, banco).

## 1. Objetivo

O organizador cria, edita e publica os próprios eventos e opera cada um numa página de gestão com
endereço próprio. F02 é dona do modelo de evento e do cálculo de vagas que F03 a F06 consomem.

## 2. Escopo

Dentro: lista `/org/events`, criação, edição, publicação, página de gestão `/org/events/:id`, módulo
de vagas e consulta de eventos à venda. Fora: compra, check-in, painel, cancelamento (pontos de
extensão vazios na página de gestão).

## 3. Contratos internos (o que F02 fornece)

| Módulo | Exporta |
|---|---|
| `src/events.js` | `validateEventInput(body)` devolve `{value}` ou `{errors}`; `createEvent(organizerId, value)`; `updateEvent(event, value)` (trava a linha com `FOR UPDATE` e recusa lotação menor que as vagas ocupadas); `publishEvent(event)`; `findOnSale()`; `findOnSaleById(id)`; `occupiedSeats(eventId, client?)`; `availableSeats(event, client?)` (zero se cancelado); `loadOwnedEvent(req, res, next)` |
| `src/routes/org.js` | rotas de `/org`, todas atrás de `requireOrganizer` |
| página de gestão | registra seções por `managePageSections` (lista de funções `(event, req) => html` que F05 e F06 preenchem) e rotas `POST /org/events/:id/...` de cada feature |

Validação (R01): nome, local obrigatórios; `startsAt` em `datetime-local` válido e no futuro;
lotação inteira >= 1; preço > 0 em reais. Mensagens: "Nome é obrigatório", "Local é obrigatório",
"Data de início deve estar no futuro", "Lotação deve ser um inteiro maior ou igual a 1", "Preço deve
ser maior que zero", "Lotação não pode ser menor que as vagas ocupadas (N)".

Status: criação grava `draft`; `POST /org/events/:id/publish` muda `draft` para `published`. Evento
cancelado não aceita edição nem publicação (F06 usa essa recusa).

`loadOwnedEvent`: carrega `events` por id **e** `organizer_id = req.user.id`; não achou, responde 404
"Evento não encontrado" sem nenhum dado.

## 4. Modelo de dados

Tabelas `events` e `tickets` de `docs/arquitetura.md` (criadas na migração de F01). Preço do ingresso
fica em `tickets.price_cents`, copiado na compra (R03).

## 5. Telas

- `/org/events`: tabela com nome, data, status e link para a gestão; botão "Novo evento".
- `/org/events/new` e `POST /org/events`: formulário; erro volta 422 com as mensagens.
- `/org/events/:id`: dados do evento, formulário de edição (`POST /org/events/:id`), botão "Publicar"
  quando rascunho, e as seções registradas por outras features.

## 6. Testing Strategy

| Critério | Teste (`test/events.test.js`) |
|---|---|
| F02-CA01 | `recusa_evento_com_campos_invalidos`, `cria_evento_valido_como_rascunho` |
| F02-CA02 | `recusa_data_no_passado_ao_criar_e_editar` |
| F02-CA03 | `publica_rascunho` |
| F02-CA04 | `pagina_de_gestao_edita_e_publica` |
| F02-CA05 | `reduzir_lotacao_abaixo_das_ocupadas_e_recusado` (insere ingresso pendente direto no banco), `aumentar_lotacao_e_aceito` |
| F02-CA06, X-F02-F01-01 | `organizador_nao_ve_evento_de_outro`, `participante_recebe_403_na_gestao` |

## 7. Riscos

- Corrida entre redução de lotação e compra: as duas travam a linha do evento (`FOR UPDATE`).
