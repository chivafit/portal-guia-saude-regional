# Controle de publicação

A integração Git da Vercel deve criar Previews das branches de trabalho. O arquivo `vercel.json` desabilita deploy automático da branch `main`. A publicação de produção passa por promoção manual de um artefato preparado. [Configuração Git da Vercel](https://vercel.com/docs/project-configuration/git-configuration)

A barreira versionada ainda precisa ser incorporada em uma janela autorizada. Até a Vercel confirmar o controle, trate qualquer merge na main como capaz de acionar produção. Confirme que checks obrigatórios e revisão estão disponíveis no plano do repositório antes de configurar a proteção da branch.

## Verificação do candidato

1. Registre revisão, ID do candidato, ID compatível de retorno e as dependências de banco. A Etapa 10 deve ter candidato próprio, sem as dependências da interface CRM.
2. Homologue em Preview e em uma restauração isolada. Antes da janela, confirme backup restaurável e hashes. Obtenha autorização específica para escrever no banco.
3. Aplique as migrations autorizadas em ordem. Para uma revisão que chama `commercial_create_payment`, rode o gate abaixo com uma conexão de leitura. Qualquer erro bloqueia a promoção.

```sh
PGSERVICE=guia-saude-backup psql -Xw -v ON_ERROR_STOP=1 -f supabase/validation/check_payment_frontend.sql
```

4. Com autorização de frontend, prepare o deploy com o domínio desassociado, confira o artefato e promova o ID exato após o aceite. Verifique alias, portal, Auth, painel, API pública, sitemap, redirecionamentos e JSON dos apps.
5. Em falha, volte primeiro ao deploy compatível identificado. A retirada de uma migration exige autorização própria e verificação de preservação dos dados.
