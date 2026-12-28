# Publicar o MyTable

Como colocar o MyTable WEB no ar, manter backup e lançar versões do Portable. A configuração é feita uma vez; depois, cada push em `main` publica sozinho.

| Serviço | Guarda | Plano grátis (conferir ao criar) |
|---|---|---|
| [Supabase](https://supabase.com) | Contas, mundos e fichas | Cerca de 500 MB de banco. Sem backup automático. Pausa após ~1 semana sem uso |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | Mapas, retratos e anexos | 10 GB. Exige forma de pagamento cadastrada |
| [Vercel](https://vercel.com) | O site | Hobby, só para uso sem fins comerciais |

O repositório é público. **Nenhuma chave, senha ou backup pode ser commitado.**

## 1. Vercel: criar o projeto

1. Crie um projeto vazio, **sem conectar o repositório Git** (quem publica é o GitHub Actions). Pela linha de comando: `npx vercel project add mytable-web`.
2. Em *Settings → General*, anote o **Project ID**. Deixe *Root Directory* vazio.
3. Anote o **Team ID** (nas configurações da conta ou do time) e o domínio, por exemplo `https://mytable-web.vercel.app`. Ele aparece abaixo como `SITE`.
4. Crie um token em *Account Settings → Tokens*.

## 2. Supabase: criar o projeto

1. Crie o projeto em uma região próxima, como São Paulo, e guarde a senha do banco.
2. Em *Authentication → URL Configuration*: *Site URL* = `SITE`; em *Redirect URLs*, adicione `SITE/**`.
3. Em *Authentication → Sign In / Providers → Email*: deixe a confirmação de e-mail ligada e a senha mínima em 8 caracteres.
4. Em *Authentication → SMTP*, configure um remetente. **Sem isso só membros da sua organização recebem e-mail.** Um Gmail serve: ative a verificação em duas etapas, crie uma [senha de app](https://support.google.com/accounts/answer/185833) e use `smtp.gmail.com`, porta `465`.
5. Opcional: traduza os textos em *Authentication → Emails*.
6. Anote o **Project ref** e a **publishable key** (*Settings → API Keys*), e crie um token de acesso em *Account → Access Tokens*.

As tabelas e funções são criadas no primeiro deploy.

### Entrar com Google (opcional)

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure a tela de consentimento e crie um *OAuth client ID* do tipo *Web application*.
2. Em *Authorized redirect URIs*: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. No Supabase, em *Providers → Google*, cole o ID e o segredo.
4. No passo 4, defina a variável `GOOGLE_LOGIN` como `1`.

## 3. Cloudflare R2: criar o bucket

1. Ative o R2 e crie o bucket `mytable-assets`. **Mantenha-o privado**: não ligue domínio público nem `r2.dev`.
2. Em *Settings → CORS Policy*, cole (trocando `SITE`):

   ```json
   [{
     "AllowedOrigins": ["SITE"],
     "AllowedMethods": ["GET", "PUT"],
     "AllowedHeaders": ["content-type"],
     "MaxAgeSeconds": 86400
   }]
   ```

3. Em *Manage API Tokens*, crie um token *Object Read & Write* **restrito a esse bucket**.
4. No Supabase, em *Edge Functions → Secrets*, defina:

   | Nome | Valor |
   |---|---|
   | `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
   | `S3_BUCKET` | `mytable-assets` |
   | `S3_REGION` | `auto` |
   | `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` | do token |
   | `SITE_ORIGINS` | `SITE` |
   | `MAX_FILE_MB`, `USER_QUOTA_MB`, `TOTAL_QUOTA_MB` | opcionais; padrão `10`, `500` e `9216` |

O teto total de 9 GB existe para não passar dos 10 GB grátis. Aumente-o se aceitar pagar pelo excedente. `MAX_FILE_MB` também existe no site, em `apps/web/src/storage/assets.js`.

## 4. GitHub: cadastrar chaves

Em *Settings → Environments*, crie `production` e restrinja-o à branch `main`. Coloque os segredos nele.

| Segredos (em `production`) | Variáveis (em *Actions → Variables*, no repositório) |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | `SUPABASE_PROJECT_REF` |
| `SUPABASE_DB_PASSWORD` | `SUPABASE_PUBLISHABLE_KEY` |
| `VERCEL_TOKEN` | `VERCEL_ORG_ID` (o Team ID) |
| | `VERCEL_PROJECT_ID` |
| | `GOOGLE_LOGIN` = `1`, se usar |

Enquanto `SUPABASE_PROJECT_REF` não existir, só os testes rodam.

## 5. Publicar

Faça push em `main` ou rode o workflow **Publicar MyTable WEB**. Ele testa e depois atualiza banco, funções e site, nessa ordem. Por isso, uma migration precisa continuar funcionando com a versão do site que ainda está no ar.

**Confira na primeira vez**, pois o ambiente local não cobre estes pontos:

- [ ] Criar conta com um e-mail de fora da organização e receber a confirmação.
- [ ] Recuperar a senha e, se ligado, entrar com Google.
- [ ] Subir um mapa, recarregar a página e ver o mapa.
- [ ] Publicar um link de jogadores e abri-lo em uma janela anônima e em um celular.

Se o upload falhar, o motivo costuma ser o CORS do bucket ou o `SITE_ORIGINS`.

Quando seus amigos já tiverem conta, dá para fechar novos cadastros em *Authentication → Sign In / Providers*.

## Backup

Crie `.env.backup` na raiz (o Git o ignora):

```bash
# Supabase → Connect → Session pooler. Codifique caracteres especiais da senha (@ vira %40).
SUPABASE_DB_URL=postgresql://postgres.<ref>:<senha>@<host>.pooler.supabase.com:5432/postgres
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_BUCKET=mytable-assets
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

- **`npm run db:backup`** grava o banco em `backups/<data>/` e baixa para `backups/files/` só os arquivos novos. Precisa do Docker aberto. A pasta contém dados de todos os usuários: guarde-a em lugar seguro.
- **Para restaurar**, crie um projeto Supabase novo e vazio, aponte `.env.backup` e as variáveis do GitHub para ele, publique (para criar as tabelas) e rode `npm run db:restore -- backups/<data>`. As pessoas mantêm a senha, mas precisam entrar de novo.
- **Para ensaiar sem risco**, acrescente `-- --local` ao backup.

## MyTable Portable

1. Atualize `version` em `apps/portable/package.json` e faça o merge em `main`.
2. Crie a tag com a mesma versão:

   ```bash
   git tag portable-v0.6.0
   git push origin portable-v0.6.0
   ```

O workflow testa e publica o instalador e o `.exe` sem instalação em *Releases*.
