# Etapa 10 — Sombra integral e alinhamento

A exportação normal usa o catálogo estático. Os dois arquivos de entrada versionados contêm objetos vazios ou null. Use apenas um checkout descartável para inserir os resultados das views públicas do Supabase restaurado.

## Reproduzir a sombra

1. Restaure o backup em ambiente sem acesso exterior. Verifique o manifesto de elegibilidade aprovado e aplique as migrations pendentes apenas na cópia. Simule as 333 transições pelo par ID e slug e aborte se algum estado inicial divergir.
2. Exporte as views anônimas public_professionals, public_organizations, public_articles, public_podcasts e public_magazines como arrays sob, respectivamente, professionals, organizations, articles, podcasts e magazines. Grave o objeto em lib/source/snapshot.json. O adaptador rejeita conjuntos incompletos, repetidos ou diferentes do manifesto. Não inclua o snapshot em commits.
3. Exporte as projeções editoriais e grave lib/data/public-editorial-metadata.json apenas nesse checkout. Faça o mesmo build da variante estática e da variante Supabase com `APPLY_PUBLIC_SITE=1 ALLOW_MISSING_PUBLIC_ENV=1 npm run build:pages`. A opção local mantém o build sem credenciais públicas remotas. Auth e RBAC são validados separadamente nos serviços da restauração.
4. Compare os dois exports com scripts/compare-etapa10-shadow.py e confronte o manifesto gerado por scripts/export-etapa10-catalog-manifest.ts com o aprovado. Registre diferenças por rota, slug e campo.

A sequência inicial dos profissionais e estabelecimentos e seus vínculos públicos usam um subconjunto explícito do manifesto aprovado. O conteúdo continua vindo das views. A leitura de imagens das matérias preserva a resolução já usada no portal e suas URLs de capa. A eventual substituição de imagens locais por novos URLs de Storage requer aprovação específica.

## Alinhamento da cadeia

O ledger versionado contém os IDs e hashes históricos, além do mapeamento das versões alternativas do Git. O SQL histórico completo permanece no pacote privado de recuperação. Execute `python3 scripts/assemble-etapa10-migrations.py DIRETORIO_SQL_PRIVADO DESTINO_NOVO`. O script verifica o SHA-256 dos 30 arquivos, exclui as versões alternativas da cadeia operacional e acrescenta as novas migrations em ordem. Use o diretório resultante apenas em ambiente isolado até autorização. Valide tanto o bootstrap em banco vazio quanto as pendências em uma restauração. O ledger remoto existente permanece como origem de verdade para as versões aplicadas. Se houver divergência, interrompa e investigue em uma cópia.

## Gatilhos e rollback

A migration limita a sincronização do JSON público às colunas que realmente o alimentam. Mudanças de status deixam de disparar essa sincronização. Gatilhos de autorização, auditoria e transição editorial permanecem ativos.

Antes do commit, aborte a transação em caso de desvio. Depois do commit, restaure primeiro a fonte estática e rode a reversão de estados pelo manifesto com os gatilhos corrigidos ainda ativos. Compare o inventário. A reversão dos gatilhos fica em supabase/rollback e pode ser executada depois. Se conteúdo ou estados mudaram desde a captura, recupere em ambiente isolado e revise a correção antes de aplicar qualquer operação externa.

## Evidência desta rodada

A comparação usa duas compilações do mesmo código com base na main 3662f52. Os 86 HTML originalmente divergentes se distribuíam entre estabelecimentos (69), matérias (12), revistas (2), cidade (1), início (1) e podcast (1).

- A ordem curada e os vínculos explícitos equalizaram as listas, os seis estabelecimentos, o início, a cidade e o sitemap.
- A capa pública existente das matérias foi preservada. Quatro páginas mantiveram a decisão original de exibir ou omitir um link de perfil. A auditoria de imagens e de SEO passou.
- Props de listas e ícones foram limitadas aos campos consumidos. Isso eliminou diferenças no payload de navegação, inclusive nas 68 páginas de estabelecimentos, sem passar o registro completo ao componente de ícone.

A comparação normalizada passou em 302 HTML, 1.486 arquivos de texto, no sitemap com 252 URLs canônicas e nos três JSON dos apps. Passaram 21 testes de Auth/admin e 26 de exportação por variante, além da suíte de edição de metadados e dos testes locais de Auth, RBAC e RLS. O lote exato de 333 estados e o rollback pós-commit preservaram o inventário. Os 96 hashes de Storage e o manifesto do dump foram conferidos novamente.

O único desvio remanescente do manifesto textual é a serialização de chaves dos objetos de podcast. Os objetos comparados e o JSON dos apps são equivalentes após a leitura. O arquivo evidencia-sombra-integral.json lista individualmente os 22 hashes de episódio e o hash do export afetado para revisão. Nenhuma alteração editorial de podcast foi aplicada.
