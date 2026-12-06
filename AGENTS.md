# AGENTS.md: porta de entrada dos agentes da Catraca

Leia este arquivo inteiro antes de tocar no código. Ele é curto de propósito: o detalhe está nos
arquivos indicados no mapa.

## Comandos

| Para | Comando |
|---|---|
| Subir tudo (banco, app e seed) | `./scripts/up.sh` |
| Derrubar tudo o que a subida iniciou | `./scripts/down.sh` |
| Rodar os gates (sintaxe e testes automatizados) | `./scripts/gates.sh` |

Produto e API de parceiros em `http://localhost:3000`. Credenciais da seed e chave de parceiro no
`README.md`.

## Regras do projeto

1. **Spec-driven.** Nenhuma feature começa sem `spec.md`, `plan.md` e `contract.md` na pasta dela.
   Item do contrato vence a spec em comportamento observável.
2. **Quem implementa não avalia.** A avaliação é feita por outro agente, de contexto vazio, contra o
   `contract.md`, e gera um `eval-report-<timestamp>.md` novo. Relatório commitado nunca é
   alterado: correção gera relatório novo.
3. **Estado do projeto** em `docs/prd/prd_progress.json`: atualize o status da feature e o caminho
   do relatório mais recente no mesmo PR.
4. **Decisões de stack** em `docs/arquitetura.md` (lotação com `FOR UPDATE`, gateway pelo banco,
   cancelamento transacional, `loadOwnedEvent`). Não as contorne.
5. **Modo padrão** usa o gateway simulado com os tempos do brief. `GATEWAY_DELAY_SCALE` menor que 1
   só nos testes.
6. **Git:** uma branch por feature (`feat/Fnn-nome`), PR para a `main`, Conventional Commits em
   pt-BR, `git add <arquivo>` (nunca `-A`), nunca `--no-verify`.
7. **Dependências npm:** `.npmrc` com `ignore-scripts=true`; instale com `npm ci`.

## Mapa dos artefatos

| O quê | Onde |
|---|---|
| PRD (features, dependências, ondas, critérios R01 a R13) | `docs/prd/PRD.md` |
| Estado de cada feature | `docs/prd/prd_progress.json` |
| Spec, plano, contrato e relatórios de avaliação | `docs/features/Fnn-nome/` |
| Decisões de stack e modelo de dados | `docs/arquitetura.md` |
| Código da aplicação | `src/` |
| Testes automatizados | `test/` |
| Scripts de ambiente e gates | `scripts/` |
