# Deploy na VPS (Hostinger, sem Docker)

Produção: https://refrigeracao.akyllagestao.com.br (app do técnico: https://api.refrigeracao.akyllagestao.com.br)

Roda ao lado dos outros projetos do servidor, isolado: usuário `refrigeracao`, pasta `/opt/refrigeracao`, banco `refrigeracao`
no PostgreSQL do host, serviços `refrigeracao-api` (porta 3433) e `refrigeracao-web` (3434), sites próprios no Caddy.
Segredos ficam só no servidor: `/opt/refrigeracao/api.env` e `web.env`.

## Atualizar (depois de commitar)

```bash
git archive --format=tar HEAD | ssh -i ~/.ssh/refrigeracao_vps root@187.77.61.172 'rm -rf /tmp/refrigeracao-release && mkdir -p /tmp/refrigeracao-release && tar -x -C /tmp/refrigeracao-release'
ssh -i ~/.ssh/refrigeracao_vps root@187.77.61.172 'RELEASE=/tmp/refrigeracao-release bash /tmp/refrigeracao-release/deploy/vps/deploy.sh'
```

A versão anterior fica em `/opt/refrigeracao/app.anterior` (voltar: parar os serviços, trocar as pastas, iniciar).

## Operação

- Logs: `journalctl -u refrigeracao-api -f` / `journalctl -u refrigeracao-web -f`
- Saúde: https://api.refrigeracao.akyllagestao.com.br/v1/health
- Backup: todo dia 02:30 (banco) e 02:45 (arquivos) em `/opt/refrigeracao/backups`, 30 dias. Copie para fora da VPS de vez em quando.
- Senha inicial do admin: `grep SEED_ADMIN_SENHA /opt/refrigeracao/api.env`
