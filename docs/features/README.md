# Convenções dos contratos

Todos os contratos usam as mesmas variáveis e o mesmo formato.

- `$WEB` e `$API`: `http://localhost:3000`.
- `$KEY`: chave de parceiro da seed, `catraca-parceiro-0001`.
- Contas da seed: organizador A `org.a@catraca.test`, organizador B `org.b@catraca.test`,
  participante `participante@catraca.test`, todas com a senha `catraca123`.
- Sessão web por `curl` com cookie: `curl -s -c a.txt -b a.txt -d 'email=...&password=...' $WEB/login`.
- Formulários são `application/x-www-form-urlencoded`; datas em `datetime-local`
  (`2027-01-15T21:00`), interpretadas em `America/Sao_Paulo`; preço em reais (`100,00` ou `100`).

Formato de cada item: `ID`, superfície (HTTP API, UI, Banco, CLI, Worker), **Dado / Quando / Então** e
como verificar. Item que exige espera do gateway diz quanto esperar no modo padrão.

O avaliador sobe o ambiente com `./scripts/up.sh` (modo padrão, tempos reais do gateway) e roda
`./scripts/gates.sh` antes dos itens. Ele não lê o código para decidir o veredito: exercita o produto por
fora e registra a resposta observada.
