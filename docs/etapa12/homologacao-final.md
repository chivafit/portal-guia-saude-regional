# Etapa 12 · Homologação de 1º de dezembro de 2026

## A. Resumo executivo

A revisão corrige perdas de leitura na paginação da carteira CRM e dá cobertura explícita à exceção de segurança da visão de duplicidades financeiras. O lançamento permanece bloqueado pela divergência do histórico de migrations e pela homologação comercial integral pendente.

## B. Repositório

Base analisada: `c1ded7b38f70f0802512c7b55d89d8b94ff686a5`, incluindo os merges #229, #230 e #231 e a correção `e59cb77`. As alterações desta rodada estão em `codex/etapa12-auditoria-final`.

## C. Correções

- `components/admin/CommercialPipeline.tsx` e `lib/admin/crm-pagination.ts`: paginação de oportunidades por cursor de ID, com detecção de cursor inválido e falhas de leitura. A ordenação visual por data é aplicada após a carga. Inclusões atrás do cursor aparecem no próximo carregamento. A leitura não oferece snapshot transacional.
- `supabase/tests/etapa8_rbac_test.sql`: escopo das verificações restrito aos registros do cenário. A suíte cobre a permissão financeira do superadministrador conforme definida na migration comercial.
- `supabase/tests/etapa10_public_layer_test.sql` e `supabase/tests/crm_directory_review_test.sql`: cobertura específica para a visão de revisão de pagamentos duplicados, incluindo barreira de segurança, bloqueio anônimo, filtro por papel e proteção do acesso direto à justificativa.

## D. Testes

| Comando ou cenário | Resultado |
| --- | --- |
| `npm run build:pages` com Supabase local sintético e aplicação do site público habilitada | Lint e build aprovados. Suítes de 50 e 31 testes, 81 aprovados, zero falhas, zero ignorados |
| `npm exec -- tsc --noEmit --incremental false` | Aprovado |
| `psql -f supabase/tests/etapa8_rbac_test.sql` no PostgreSQL isolado com fixtures históricas equivalentes | 89 aprovados, zero falhas. A suíte sinaliza o total via RAISE e reverte as fixtures |
| `psql -f supabase/tests/etapa10_public_layer_test.sql` no PostgreSQL isolado | 50 aprovados, zero falhas |
| `psql -v ON_ERROR_STOP=1 -f supabase/tests/crm_directory_review_test.sql` no PostgreSQL isolado | Aprovado, com transação revertida |
| Auth e PostgREST locais, leitura de 1.001 oportunidades sintéticas em páginas de 200 | 1.001 originais lidas uma vez. Soma de 1.002.000 centavos. Inclusão concorrente atrás do cursor e edição à frente observadas conforme a semântica documentada |

## E. Infraestrutura

O check Supabase dos PRs #229 a #231 foi pulado. O check do merge atual [falhou por versões remotas ausentes no diretório local](https://github.com/chivafit/portal-guia-saude-regional/runs/142994270139). O ledger oficial possui 43 versões. Trinta versões históricas remotas faltam no diretório atual, 23 versões legadas locais não constam no ledger e as quatro versões CRM pendentes são `20261201140000`, `20261201141000`, `20261201142000` e `20261201202145`. A tabela de prospecção e a RPC de reconciliação ainda estão ausentes em produção.

Os checks Vercel de #230 e #231 passaram. O domínio oficial estava associado a `dpl_9iYks4JVz24q4wMNZUrUz6wMkkgi`, commit `ab9f198`. O apex redireciona para www. Nenhuma alteração remota foi executada.

## F. Segurança

A visão de duplicidades financeiras usa barreira de segurança e filtro por `finance.manage`, com acesso anônimo negado. No ensaio isolado, papel comercial e conta sem papel consultaram zero linhas, o papel financeiro recebeu a revisão prevista e foi negado ao tentar ler diretamente a coluna de justificativa. As inspeções remotas se limitaram a catálogo e permissões declaradas. A revisão independente continua pendente.

## G. Visual

Chrome autenticado na rota isolada `/admin/anunciantes/`. Larguras configuradas de 390, 430, 768, 1024 e 1440 px. Em todas, largura útil e largura rolável da raiz coincidiram. A verificação cobre esta rota, e a galeria das demais telas permanece pendente.

## H. Operação comercial

A revisão SQL cobre reconciliação de oportunidades antigas, qualificação, permissões, Fundadores e pagamentos no cenário isolado. A coleta de evidências para Stripe Sandbox e a jornada integrada até benefício e encerramento segue pendente. O aceite deve passar por diretório, oportunidade, proposta, aceite, contrato, Fundadores, pagamento, estorno e conferência financeira, com dados sintéticos.

## I. Pendências

1. Alta · reconciliar as versões históricas pelo conteúdo SQL e ensaiar a cadeia sobre uma restauração recente. A aceitação do laboratório local como substituto do Preview hospedado exige aprovação expressa.
2. Alta · completar jornada operacional, pausa e retomada explícita, Stripe Sandbox e revisão de segurança independente.
3. Alta · homologar as telas comerciais restantes e anexar capturas sem dados pessoais.
4. Alta · confirmar backup atualizado, artefato staged exato, compatibilidade do deploy de retorno e autorização da janela.

## J. Publicação e recuperação

1. Congelar commit, ledger, hashes dos SQLs, artefato staged e ID da versão ativa. Confirmar backup recuperável e eficácia do retorno.
2. Após autorização específica e reconciliação histórica, aplicar somente as versões aprovadas em ordem e conferir ledger, RLS e RPCs após cada uma. Parar diante de drift, falha SQL ou mudança inesperada de permissão.
3. Rodar gate sobre o esquema atualizado. Promover somente o staged testado e autorizado.
4. Conferir aliases, login, páginas públicas, prospecção e leituras comerciais. Preservar dados financeiros evitando transações reais durante o smoke test.
5. Se houver regressão, reassociar os domínios ao artefato anterior homologado e reconfirmar portal e painel. Qualquer recuperação de banco deve seguir o ensaio aprovado, sem reversão destrutiva improvisada.

## K. Parecer

**Técnico, segurança, infraestrutura, publicação e operação comercial · NO-GO.** As suítes executadas passaram. Os critérios pendentes de I ainda impedem a liberação integral.
