# F01 Fundação: plano

1. **Esqueleto e harness.** `package.json` (express, pg), `.npmrc`, `Dockerfile`, `compose.yaml`,
   `scripts/up.sh`, `scripts/down.sh`, `/health`. Check: `./scripts/up.sh` e `curl $WEB/health`.
2. **Banco e seed.** `db.js`, migração completa, `seed.js`. Check: subir duas vezes, contar usuários.
3. **Contas e acesso.** `auth.js`, `views.js`, telas de cadastro e login, middlewares. Check: testes de
   `test/auth.test.js`.
4. **Gates.** `compose.test.yaml`, `scripts/gates.sh`. Check: `./scripts/gates.sh` termina com 0.
