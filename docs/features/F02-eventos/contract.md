# F02 Eventos do organizador: contrato

Convenções em `docs/features/README.md`. Pré-requisito: F01 no ar (`./scripts/up.sh`).

## Quality gates

`./scripts/gates.sh` termina com 0.

## Coverage Manifest

| Critério | Itens |
|---|---|
| F02-CA01 | F02-01, F02-02 |
| F02-CA02 | F02-03 |
| F02-CA03 | F02-04 |
| F02-CA04 | F02-05 |
| F02-CA05 | F02-06, F02-07 |
| F02-CA06 | F02-08 |
| X-F02-F01-01 | F02-09 |

## Itens

**F02-01** (UI). Dado A logado; quando envia `POST /org/events` sem nome, depois com lotação `0`, depois
com preço `0`; então cada resposta é 422 com a mensagem do campo e nenhum evento é criado (a lista de A
não muda).

**F02-02** (UI). Dado A logado; quando envia `POST /org/events` com nome, local, data no mês seguinte,
lotação 2 e preço `100,00`; então é levado (302) para `/org/events/<id>` e a página mostra o evento com
status "Rascunho".

**F02-03** (UI). Dado A logado; quando cria evento com a data de ontem; então 422 com "Data de início
deve estar no futuro". Quando edita um evento existente para a data de ontem; então 422 com a mesma
mensagem e a data não muda.

**F02-04** (UI). Dado um rascunho de A; quando envia `POST /org/events/<id>/publish`; então a página de
gestão mostra status "Publicado" e o botão "Publicar" some.

**F02-05** (UI). Dado A logado; quando abre `/org/events/<id>`; então a página tem o formulário de
edição com os dados do evento e, para rascunho, o botão "Publicar"; editar o nome por
`POST /org/events/<id>` muda o nome exibido.

**F02-06** (CLI). Antes de F03 não existe compra pela interface, e o avaliador não escreve no banco.
Quando roda `./scripts/gates.sh`; então a saída tem `✔ reduzir_lotacao_abaixo_das_ocupadas_e_recusado`.
O teste cria, pela própria aplicação de teste, um evento de lotação 2 com 2 vagas ocupadas (um
pendente e um confirmado), envia a edição para lotação 1 pela tela e verifica 422 com "Lotação não pode
ser menor que as vagas ocupadas (2)" e a lotação ainda 2 no banco. A mesma regra é exercitada de novo
pela interface, com compras reais, no item F03-12.

**F02-07** (CLI, UI). Quando roda `./scripts/gates.sh`; então a saída tem `✔ aumentar_lotacao_e_aceito`
(evento de lotação 2 com 2 vagas ocupadas aceita a edição para 3). Pela interface, A edita a lotação de
um evento para 3 e a página mostra "Lotação: 3".

**F02-08** (UI). Dado um evento de A; quando B logado abre `/org/events`; então o evento de A não está
na lista. Quando B abre `/org/events/<id do evento de A>`; então 404 com "Evento não encontrado" e o
corpo não contém o nome nem o local do evento. `POST /org/events/<id>` e `/publish` por B também
respondem 404 e não alteram nada.

**F02-09** (UI). Dado o login de A pela tela de F01; quando abre a página de gestão do próprio evento;
então vê os dados. Dado o participante da seed logado; quando abre a mesma página; então 403 com
"Acesso restrito a organizadores" e sem dados do evento.
