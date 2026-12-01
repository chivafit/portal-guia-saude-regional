# Complemento de homologação · PR #232

Base funcional: `db2fd7f`. A revisão de código e os 81 testes aprovados da rodada anterior permanecem válidos para esta alteração documental. A revisão de segurança foi [solicitada em separado](https://github.com/chivafit/portal-guia-saude-regional/pull/232#issuecomment-7326288176).

## Reconciliação

A [matriz de migrations](matriz-migrations.md) enumera 70 versões distintas. O ledger contém 43 versões, das quais 30 estão ausentes do diretório Git. As 30 foram recuperadas de material privado e todas tiveram SHA-256 idêntico ao da declaração original no ledger. Das 13 versões versionadas em ambos, nove também são idênticas. As quatro diferenças são:

- `20261130171206` e `20261201100000`. O ledger registra uma única linha e o Git tem respectivamente 57 e 99 linhas. Usar o esquema restaurado e os artefatos originais para provar aplicação e equivalência.
- `20261202100000` e `20261203100000`. O SQL recuperado difere do Git em conteúdo de linhas. Revisar as diferenças em ambiente privado e comprovar seu efeito no esquema antes de propor alinhamento.
- As 23 versões legadas locais ficam fora da cadeia proposta até a comparação de objetos com a cadeia real. As quatro migrations CRM permanecem pendentes.

Nenhum reparo de ledger foi executado. A comparação usa `sha256(convert_to(statements[1], 'UTF8'))` no ledger e SHA-256 dos bytes dos arquivos locais. As declarações remotas completas não foram incluídas no Git.

## Restauração isolada

O manifesto do backup integral disponível de 30/11 às 17h12 UTC passou em cinco verificações de hash. Foi capturado um dump novo apenas do esquema oficial via `pg_dump --schema-only --format=custom`, sem dados pessoais. SHA-256 `af7180d5e6179dedc18b5d47ff2432392e470bdaa582ecd325564f60aa8986bf`.

O ensaio em bancos novos no PostgreSQL nativo falhou primeiro por propriedade de `supabase_admin`. Com `pg_restore --no-owner --exit-on-error`, avançou até configuração do Realtime reservada ao papel privilegiado (`log_min_messages`). Uma restauração integral com ACL e serviços gerenciados ainda precisa ser ensaiada. O laboratório local cobre transações PostgreSQL, Auth, PostgREST e RLS em fixtures. O Preview hospedado acrescenta o bootstrap dos papéis gerenciados, Realtime, integração Git e cadeia remota, além do comportamento da plataforma. A aceitação do laboratório como substituto formal depende de aprovação específica e ainda exige resolver as lacunas de recuperação.

## Pausa e retomada

No PostgreSQL local, em uma única transação descartável, verifiquei EXECUTE nas sete RPCs antes da pausa, apliquei o SQL de pausa existente e confirmei 0/7 permissões EXECUTE para authenticated, 0/7 para anon e ausência de linhas visíveis nas cinco tabelas sob authenticated. Removi as cinco políticas de pausa, restaurei os sete grants e confirmei 7/7 permissões de volta para authenticated e 0/7 para anon. A transação finalizou com rollback. O ensaio não comprova retomada por API após commit e recarga do cache PostgREST.

## Stripe, interface e release

O SHA funcional do PR #232 não contém Stripe Checkout, Billing nem webhook Stripe. Os artefatos de Sandbox de outras branches são evidência separada. A jornada integrada exige identificar o candidato Stripe aprovado e definir sua associação ao candidato comercial antes de executar o ciclo completo. Não houve cobrança real.

Chrome autenticado com dados sintéticos verificou Contratos, Pagamentos, Financeiro, Planos, Benefícios, Promoções, Espaços publicitários, Veiculações e Indicadores em 390, 430, 768, 1024 e 1440 px. Nas 45 observações, o título esperado estava presente e a raiz apresentou zero overflow horizontal. Capturas e validação visual dos estados preenchidos continuam pendentes. O Preview informado READY e os resultados anteriores continuam vinculados a `db2fd7f`.

A barreira de release permanece fechada. Antes de preparar um staged definitivo, resolver o alinhamento, restaurar a cópia compatível, ensaiar o fluxo Stripe no SHA candidato e obter revisão independente com os achados resolvidos. Na janela autorizada, confirmar backup recuperável, hashes, permissões e versão de retorno, aplicar somente versões aprovadas, executar gate e promover exatamente o staged homologado. Em regressão do frontend, voltar ao deploy compatível anterior. Para recuperação do banco, usar somente um procedimento previamente ensaiado que preserve o histórico.

**Parecer técnico, segurança, infraestrutura, publicação e operação comercial · NO-GO.**
