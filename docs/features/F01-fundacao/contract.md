# F01 Fundação: contrato

Convenções em `docs/features/README.md`.

## Pré-requisitos

- Docker com Compose v2 e Node.js LTS; porta 3000 livre.
- Clone limpo, sem `.env` (o modo padrão não precisa de nenhuma variável).

## Quality gates

- `./scripts/gates.sh` termina com código 0 e imprime o resumo do `node --test` com `pass` maior que zero e `fail 0`.

## Coverage Manifest

| Critério | Itens |
|---|---|
| F01-CA01 | F01-01 |
| F01-CA02 | F01-02 |
| F01-CA03 | F01-03 |
| F01-CA04 | F01-04 |
| F01-CA05 | F01-05, F01-06 |
| F01-CA06 | F01-07 |
| F01-CA07 | F01-08 |

## Itens

**F01-01** (CLI, HTTP). Dado um clone limpo; quando roda `./scripts/up.sh`; então o comando termina com
0, `curl -s $WEB/health` responde `{"status":"ok"}` e o login de `org.a@catraca.test`,
`org.b@catraca.test` e `participante@catraca.test` com `catraca123` funciona (302 para fora do `/login`).

**F01-02** (CLI). Dado o ambiente no ar; quando roda `./scripts/up.sh` de novo e depois
`./scripts/down.sh && ./scripts/up.sh`; então as duas subidas terminam com 0, sem erro de seed no log
(`docker compose logs app`), e os três logins de F01-01 seguem funcionando.

**F01-03** (CLI). Dado o ambiente no ar; quando roda `./scripts/down.sh`; então `curl $WEB/health`
falha por conexão recusada e `docker ps --filter label=com.docker.compose.project=catraca -q` não
lista nada.

**F01-04** (CLI). Quando roda `./scripts/gates.sh`; então termina com 0 e a saída mostra testes
executados (linhas `ℹ pass N` com N > 0 e `ℹ fail 0`).

**F01-05** (UI). Dado um visitante; quando envia `POST /signup` com nome, e-mail novo e senha; então é
levado para a vitrine logado (o cabeçalho mostra o nome e "Sair"), `POST /logout` encerra a sessão e
`POST /login` com as mesmas credenciais entra de novo.

**F01-06** (UI). Dado um e-mail já cadastrado; quando envia `POST /signup` com ele; então a resposta
mostra "E-mail já cadastrado" e nenhuma conta nova é criada (o login com a senha nova falha).

**F01-07** (UI). Quando envia `POST /login` com senha errada para um e-mail existente e para um e-mail
inexistente; então as duas respostas mostram a mesma mensagem "E-mail ou senha inválidos".

**F01-08** (UI). Quando um visitante abre `GET /org/events`; então recebe 302 para `/login`. Quando o
participante da seed, logado, abre `GET /org/events`; então recebe 403 com "Acesso restrito a
organizadores".
