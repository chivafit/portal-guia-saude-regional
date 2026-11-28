-- Etapa 6 — decisões sobre as pendências da auditoria (aprovadas pelo responsável).
-- Idempotente e não destrutiva: nenhum arquivo, linha ou coluna é excluído.

-- 1) Revista: remove os links de PDF que retornam 404 (inclusive em produção).
--    Os flipbooks (public_edition->'flipbook') são mantidos.
update public.magazines
set media_url = '',
    public_edition = public_edition - 'pdfUrl'
where media_url in (
  '/revista/guia-saude-piumhi-2025.pdf',
  '/revista/destaque-piumhi-saude.pdf',
  '/revista/guia-saude-piumhi-2023.pdf',
  '/revista/guia-saude-piumhi-2022.pdf',
  '/revista/guia-saude-piumhi-2021.pdf'
)
or public_edition->>'pdfUrl' in (
  '/revista/guia-saude-piumhi-2025.pdf',
  '/revista/destaque-piumhi-saude.pdf',
  '/revista/guia-saude-piumhi-2023.pdf',
  '/revista/guia-saude-piumhi-2022.pdf',
  '/revista/guia-saude-piumhi-2021.pdf'
);

-- 2) 14ª edição: preservada sem capa/PDF até os materiais existirem (nada a fazer).

-- 3) Poupa Minas: remove o nome de pessoa física dos apelidos de busca,
--    na coluna e no registro JSONB completo.
update public.organizations
set aliases = array_remove(aliases, 'Márcia Maria Lopes'),
    public_record = jsonb_set(
      public_record, '{aliases}',
      coalesce((select jsonb_agg(a) from jsonb_array_elements(public_record->'aliases') a
                where a #>> '{}' <> 'Márcia Maria Lopes'), '[]'::jsonb)),
    updated_at = now()
where slug = 'poupa-minas-piumhi'
  and ('Márcia Maria Lopes' = any(aliases)
       or public_record->'aliases' ? 'Márcia Maria Lopes');

-- 4) Advisor multiple_permissive_policies: mantido (desempenho, sem risco de
--    segurança — as duas políticas só concedem leitura de publicados ou acesso
--    a administradores).
