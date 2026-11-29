// Definição declarativa dos módulos de cadastro do painel. O mesmo motor de lista e
// formulário (components/admin/Resource*.tsx) atende todos os módulos, sempre com as
// permissões reais do banco (RLS); os campos `perm` aqui só ajustam a interface.
import { isHttpUrl, isYoutubeUrl, isEmail } from "./format";

export type FieldType =
  | "text" | "textarea" | "number" | "boolean" | "select" | "date" | "datetime" | "url" | "email" | "tel"
  | "slug" | "tags" | "list" | "image" | "images" | "file" | "richtext" | "fk" | "uuids" | "m2m" | "locations" | "readonly";

export type RefConfig = { table: string; label: string; filter?: { column: string; op: "eq" | "ilike"; value: string } };

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  section?: string;
  required?: boolean;
  help?: string;
  maxLength?: number;
  options?: { value: string; label: string }[];
  ref?: RefConfig;
  join?: { table: string; self: string; other: string };
  slugFrom?: string;
  bucket?: string;
  entityType?: string;
  role?: string;
  accept?: string;
  wide?: boolean;
  validate?: (value: unknown) => string | null;
  /** Campo só editável por quem tem esta permissão (senão aparece somente leitura). */
  editPermission?: string;
};

export type Column = { key: string; label: string; kind?: "text" | "status" | "date" | "datetime" | "bool" | "featured" | "image" | "count" | "badge"; sortable?: boolean };

export type Filter = {
  key: string;
  label: string;
  options?: { value: string; label: string }[];
  ref?: RefConfig;
  /** eq: coluna = valor | featured: tipo de destaque | embed: filtro por tabela de vínculo */
  mode: "eq" | "featured" | "embed" | "bool";
  embed?: { table: string; column: string };
};

export type Resource = {
  key: string;
  path: string;
  title: string;
  singular: string;
  table: string;
  permission: string;
  readPermission: string;
  csvPermission?: string;
  select: string;
  /** Colunas carregadas na edição (padrão: *). */
  editSelect?: string;
  titleField: string;
  searchColumns: string[];
  columns: Column[];
  filters: Filter[];
  fields: Field[];
  defaults?: Record<string, unknown>;
  workflow: boolean;
  /** Aprovar/publicar exige content.publish (conteúdo editorial). */
  publishPermission?: string;
  orderBy: { column: string; ascending: boolean };
  publicPath?: (row: Record<string, unknown>) => string | null;
  description?: string;
  allowDelete?: boolean;
};

const STATUS_FILTER: Filter = {
  key: "editorial_status", label: "Situação", mode: "eq",
  options: [
    { value: "draft", label: "Rascunho" }, { value: "in_review", label: "Em revisão" }, { value: "approved", label: "Aprovado" },
    { value: "published", label: "Pronto para o portal" }, { value: "archived", label: "Arquivado" },
  ],
};
const CITY_REF: RefConfig = { table: "cities", label: "name" };
const CITY_FILTER: Filter = { key: "city_id", label: "Cidade", mode: "eq", ref: CITY_REF };
const FEATURED_FILTER: Filter = {
  key: "featured", label: "Destaque", mode: "featured",
  options: [{ value: "none", label: "Sem destaque" }, { value: "editorial", label: "Editorial" }, { value: "commercial", label: "Comercial" }],
};
const VERIFICATION = [
  { value: "", label: "Não informado" }, { value: "verified", label: "Verificado" }, { value: "pending", label: "A verificar" },
  { value: "partial", label: "Parcial" }, { value: "outdated", label: "Desatualizado" },
];
const urlCheck = (value: unknown) => (!value || isHttpUrl(String(value)) ? null : "Informe um endereço completo, começando por https://");
const youtubeCheck = (value: unknown) => (!value || isYoutubeUrl(String(value)) ? null : "Informe um link do YouTube (https://www.youtube.com/… ou https://youtu.be/…)");
const emailCheck = (value: unknown) => (!value || isEmail(String(value)) ? null : "Informe um e-mail válido");

export const PROFESSIONS = ["Médico", "Dentista", "Enfermeiro", "Farmacêutico", "Fisioterapeuta", "Fonoaudiólogo", "Nutricionista",
  "Psicólogo", "Psicanalista", "Terapeuta Ocupacional", "Tecnólogo em radiologia", "Educador físico", "Biomédico", "Outro"];

export const RESOURCES: Record<string, Resource> = {
  professionals: {
    key: "professionals", path: "/admin/profissionais/", title: "Profissionais", singular: "profissional",
    table: "professionals", permission: "directory.manage", readPermission: "directory.read_private", csvPermission: "directory.manage",
    select: "id, slug, name, editorial_status, featured, featured_kind, photo_url, phone, whatsapp, updated_at, profession:public_profile->>profession, city:cities(name)",
    titleField: "name", searchColumns: ["name", "slug", "registration"],
    columns: [
      { key: "photo_url", label: "", kind: "image" },
      { key: "name", label: "Nome", sortable: true },
      { key: "profession", label: "Profissão" },
      { key: "city.name", label: "Cidade" },
      { key: "featured_kind", label: "Destaque", kind: "featured" },
      { key: "editorial_status", label: "Situação", kind: "status", sortable: true },
      { key: "updated_at", label: "Atualizado", kind: "datetime", sortable: true },
    ],
    filters: [CITY_FILTER, { key: "specialty", label: "Especialidade", mode: "embed", ref: { table: "specialties", label: "name" }, embed: { table: "professional_specialties", column: "specialty_id" } }, STATUS_FILTER, FEATURED_FILTER],
    workflow: true, orderBy: { column: "name", ascending: true },
    publicPath: (row) => `/profissionais/${row.slug}/`,
    fields: [
      { key: "name", label: "Nome completo", type: "text", required: true, maxLength: 160, section: "Identificação" },
      { key: "display_name", label: "Nome de exibição", type: "text", maxLength: 160, section: "Identificação", help: "Opcional. Ex.: Dra. Ana Souza." },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "name", required: true, section: "Identificação" },
      { key: "city_id", label: "Cidade", type: "fk", ref: CITY_REF, required: true, section: "Identificação" },
      { key: "public_profile.profession", label: "Profissão", type: "select", options: PROFESSIONS.map((value) => ({ value, label: value })), section: "Atuação" },
      { key: "public_profile.professionLabel", label: "Profissão como exibida", type: "text", maxLength: 80, section: "Atuação", help: "Ex.: Médica, Psicóloga." },
      { key: "public_profile.specialty", label: "Especialidade (texto exibido)", type: "text", maxLength: 160, section: "Atuação" },
      { key: "specialties", label: "Especialidades vinculadas", type: "m2m", ref: { table: "specialties", label: "name" }, join: { table: "professional_specialties", self: "professional_id", other: "specialty_id" }, section: "Atuação" },
      { key: "registration", label: "Registro profissional e conselho", type: "text", maxLength: 80, section: "Atuação", help: "Ex.: CRM-MG 12345 · RQE 6789. Só informe o que puder ser confirmado em fonte oficial." },
      { key: "verification_status", label: "Verificação", type: "select", options: VERIFICATION, section: "Atuação" },
      { key: "last_verified_at", label: "Data da última verificação", type: "date", section: "Atuação" },
      { key: "bio", label: "Biografia / resumo", type: "textarea", maxLength: 3000, section: "Perfil", wide: true },
      { key: "public_profile.education", label: "Formação", type: "textarea", maxLength: 1500, section: "Perfil", wide: true },
      { key: "public_profile.services", label: "Serviços", type: "list", section: "Perfil", help: "Um serviço por linha." },
      { key: "insurances", label: "Convênios", type: "m2m", ref: { table: "insurance_plans", label: "name" }, join: { table: "professional_insurance", self: "professional_id", other: "insurance_id" }, section: "Perfil" },
      { key: "public_profile.insuranceInfo", label: "Observação sobre convênios", type: "text", maxLength: 300, section: "Perfil" },
      { key: "organizations", label: "Estabelecimentos onde atende", type: "m2m", ref: { table: "organizations", label: "name" }, join: { table: "organization_professionals", self: "professional_id", other: "organization_id" }, section: "Atendimento" },
      { key: "public_profile.locations", label: "Locais de atendimento", type: "locations", section: "Atendimento", wide: true },
      { key: "address", label: "Endereço principal", type: "text", maxLength: 300, section: "Atendimento" },
      { key: "phone", label: "Telefone", type: "tel", maxLength: 40, section: "Contato" },
      { key: "whatsapp", label: "WhatsApp", type: "tel", maxLength: 40, section: "Contato" },
      { key: "website", label: "Site", type: "url", validate: urlCheck, section: "Contato" },
      { key: "instagram", label: "Instagram", type: "url", validate: urlCheck, section: "Contato", help: "Link completo do perfil." },
      { key: "photo_url", label: "Foto", type: "image", bucket: "professional-photos", entityType: "professional", role: "photo", section: "Imagem" },
      { key: "featured_kind", label: "Destaque", type: "readonly", section: "Destaque", help: "Gerencie em Comercial → Destaques. Destaque editorial não é anúncio pago." },
    ],
  },

  organizations: {
    key: "organizations", path: "/admin/estabelecimentos/", title: "Estabelecimentos", singular: "estabelecimento",
    table: "organizations", permission: "directory.manage", readPermission: "directory.read_private", csvPermission: "directory.manage",
    select: "id, slug, name, category, neighborhood, editorial_status, featured, featured_kind, logo_url, phone, updated_at, city:cities(name)",
    titleField: "name", searchColumns: ["name", "slug", "category", "neighborhood"],
    columns: [
      { key: "logo_url", label: "", kind: "image" },
      { key: "name", label: "Nome", sortable: true },
      { key: "category", label: "Categoria", sortable: true },
      { key: "neighborhood", label: "Bairro" },
      { key: "featured_kind", label: "Destaque", kind: "featured" },
      { key: "editorial_status", label: "Situação", kind: "status", sortable: true },
      { key: "updated_at", label: "Atualizado", kind: "datetime", sortable: true },
    ],
    filters: [CITY_FILTER, { key: "category", label: "Categoria", mode: "eq", ref: { table: "organizations", label: "category" } }, STATUS_FILTER, FEATURED_FILTER],
    workflow: true, orderBy: { column: "name", ascending: true },
    publicPath: (row) => `/empresas/${row.slug}/`,
    fields: [
      { key: "name", label: "Nome", type: "text", required: true, maxLength: 160, section: "Identificação" },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "name", required: true, section: "Identificação" },
      { key: "category", label: "Categoria", type: "text", required: true, maxLength: 120, section: "Identificação", help: "Ex.: Hospital, Clínica odontológica, Farmácia, Laboratório." },
      { key: "subcategories", label: "Subcategorias", type: "tags", section: "Identificação" },
      { key: "city_id", label: "Cidade", type: "fk", ref: CITY_REF, required: true, section: "Localização" },
      { key: "neighborhood", label: "Bairro", type: "text", maxLength: 120, section: "Localização" },
      { key: "address", label: "Endereço", type: "text", maxLength: 300, section: "Localização" },
      { key: "map_url", label: "Link do mapa", type: "url", validate: urlCheck, section: "Localização" },
      { key: "phone", label: "Telefones", type: "tel", maxLength: 120, section: "Contato" },
      { key: "whatsapp", label: "WhatsApp", type: "tel", maxLength: 40, section: "Contato" },
      { key: "website", label: "Site", type: "url", validate: urlCheck, section: "Contato" },
      { key: "instagram", label: "Instagram", type: "url", validate: urlCheck, section: "Contato" },
      { key: "hours", label: "Horários", type: "textarea", maxLength: 600, section: "Atendimento" },
      { key: "summary", label: "Descrição", type: "textarea", maxLength: 3000, section: "Atendimento", wide: true },
      { key: "services", label: "Serviços", type: "list", section: "Atendimento", help: "Um serviço por linha." },
      { key: "insurances", label: "Convênios", type: "m2m", ref: { table: "insurance_plans", label: "name" }, join: { table: "organization_insurance", self: "organization_id", other: "insurance_id" }, section: "Atendimento" },
      { key: "professionals", label: "Profissionais vinculados", type: "m2m", ref: { table: "professionals", label: "name" }, join: { table: "organization_professionals", self: "organization_id", other: "professional_id" }, section: "Atendimento" },
      { key: "logo_url", label: "Logo", type: "image", bucket: "organization-media", entityType: "organization", role: "logo", section: "Imagens" },
      { key: "cover_image_url", label: "Capa", type: "image", bucket: "organization-media", entityType: "organization", role: "cover", section: "Imagens" },
      { key: "gallery_urls", label: "Galeria", type: "images", bucket: "organization-media", entityType: "organization", role: "gallery", section: "Imagens" },
      { key: "verification_status", label: "Verificação", type: "select", options: VERIFICATION, section: "Verificação" },
      { key: "last_verified_at", label: "Data da última verificação", type: "date", section: "Verificação" },
      { key: "source_urls", label: "Fontes consultadas", type: "list", section: "Verificação", help: "Um link por linha." },
      { key: "relationship", label: "Relação comercial", type: "readonly", section: "Destaque", help: "organic = cadastro gratuito; partner/sponsored = relação comercial. Alterações comerciais ficam no módulo Comercial." },
      { key: "featured_kind", label: "Destaque", type: "readonly", section: "Destaque" },
    ],
  },

  specialties: {
    key: "specialties", path: "/admin/especialidades/", title: "Especialidades", singular: "especialidade",
    table: "specialties", permission: "directory.manage", readPermission: "directory.read_private", csvPermission: "directory.manage",
    select: "id, slug, name, category, synonyms, editorial_status, updated_at",
    titleField: "name", searchColumns: ["name", "slug", "category"],
    columns: [
      { key: "name", label: "Nome", sortable: true }, { key: "category", label: "Categoria", sortable: true },
      { key: "synonyms", label: "Sinônimos" }, { key: "editorial_status", label: "Situação", kind: "status", sortable: true },
    ],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "name", ascending: true },
    fields: [
      { key: "name", label: "Nome", type: "text", required: true, maxLength: 120 },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "name", required: true },
      { key: "category", label: "Categoria", type: "text", maxLength: 80 },
      { key: "synonyms", label: "Sinônimos", type: "tags", help: "Termos usados na busca. Ex.: ginecologista, saúde da mulher." },
      { key: "icon", label: "Ícone", type: "text", maxLength: 60, help: "Nome do ícone já usado no portal, se houver." },
    ],
  },

  insurance_plans: {
    key: "insurance_plans", path: "/admin/convenios/", title: "Convênios", singular: "convênio",
    table: "insurance_plans", permission: "directory.manage", readPermission: "directory.read_private", csvPermission: "directory.manage",
    select: "id, name, editorial_status, updated_at",
    titleField: "name", searchColumns: ["name"],
    columns: [{ key: "name", label: "Nome", sortable: true }, { key: "editorial_status", label: "Situação", kind: "status" }, { key: "updated_at", label: "Atualizado", kind: "datetime", sortable: true }],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "name", ascending: true },
    description: "Cadastre somente convênios confirmados. Os vínculos com profissionais e estabelecimentos são feitos no cadastro de cada um.",
    fields: [{ key: "name", label: "Nome do convênio", type: "text", required: true, maxLength: 120 }],
  },

  cities: {
    key: "cities", path: "/admin/cidades/", title: "Cidades", singular: "cidade",
    table: "cities", permission: "cities.manage", readPermission: "directory.read_private",
    select: "id, slug, name, state, region, editorial_status, updated_at",
    titleField: "name", searchColumns: ["name", "slug", "region"],
    columns: [{ key: "name", label: "Cidade", sortable: true }, { key: "state", label: "UF" }, { key: "region", label: "Região" }, { key: "editorial_status", label: "Situação", kind: "status" }],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "name", ascending: true },
    publicPath: (row) => `/cidades/${row.slug}/`,
    description: "Piumhi é a cidade inicial. Cadastre novas cidades somente quando houver conteúdo real para elas.",
    fields: [
      { key: "name", label: "Nome", type: "text", required: true, maxLength: 120 },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "name", required: true },
      { key: "state", label: "UF", type: "text", required: true, maxLength: 2 },
      { key: "region", label: "Região", type: "text", maxLength: 120 },
      { key: "institutional_info", label: "Informações institucionais", type: "textarea", maxLength: 3000, wide: true },
    ],
  },

  articles: {
    key: "articles", path: "/admin/materias/", title: "Matérias", singular: "matéria",
    table: "articles", permission: "content.manage", readPermission: "content.manage", csvPermission: "content.manage", publishPermission: "content.publish",
    select: "id, slug, title, author, category, published_on, editorial_status, cover_url, updated_at",
    titleField: "title", searchColumns: ["title", "slug", "author", "category"],
    columns: [
      { key: "cover_url", label: "", kind: "image" }, { key: "title", label: "Título", sortable: true }, { key: "author", label: "Autor" },
      { key: "category", label: "Categoria" }, { key: "published_on", label: "Data", kind: "date", sortable: true },
      { key: "editorial_status", label: "Situação", kind: "status", sortable: true },
    ],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "published_on", ascending: false },
    publicPath: (row) => `/materias/${row.slug}/`,
    fields: [
      { key: "title", label: "Título", type: "text", required: true, maxLength: 200, section: "Texto" },
      { key: "subtitle", label: "Subtítulo", type: "text", maxLength: 300, section: "Texto" },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "title", required: true, section: "Texto" },
      { key: "excerpt", label: "Resumo", type: "textarea", maxLength: 500, section: "Texto" },
      { key: "body_html", label: "Corpo da matéria", type: "richtext", section: "Texto", wide: true },
      { key: "author", label: "Autor", type: "text", maxLength: 120, section: "Autoria" },
      { key: "author_role", label: "Função do autor", type: "text", maxLength: 120, section: "Autoria" },
      { key: "category", label: "Categoria", type: "text", maxLength: 80, section: "Autoria" },
      { key: "tags", label: "Tags", type: "tags", section: "Autoria" },
      { key: "published_on", label: "Data de publicação", type: "date", section: "Autoria" },
      { key: "cover_url", label: "Capa", type: "image", bucket: "article-media", entityType: "article", role: "cover", section: "Imagem" },
      { key: "cover_alt", label: "Texto alternativo da capa", type: "text", maxLength: 200, section: "Imagem", help: "Descreva a imagem para leitores de tela." },
      { key: "related_professionals", label: "Profissionais relacionados", type: "uuids", ref: { table: "professionals", label: "name" }, section: "Relacionados" },
      { key: "related_organizations", label: "Estabelecimentos relacionados", type: "uuids", ref: { table: "organizations", label: "name" }, section: "Relacionados" },
      { key: "related_podcasts", label: "Podcasts relacionados", type: "uuids", ref: { table: "podcasts", label: "title" }, section: "Relacionados" },
      { key: "meta_title", label: "Título para buscadores (SEO)", type: "text", maxLength: 70, section: "SEO" },
      { key: "meta_description", label: "Descrição para buscadores (SEO)", type: "textarea", maxLength: 170, section: "SEO" },
      { key: "canonical_url", label: "URL canônica", type: "url", validate: urlCheck, section: "SEO", help: "Deixe em branco para usar o endereço padrão da matéria." },
    ],
  },

  magazines: {
    key: "magazines", path: "/admin/revistas/", title: "Revistas", singular: "edição",
    table: "magazines", permission: "content.manage", readPermission: "content.manage", csvPermission: "content.manage", publishPermission: "content.publish",
    select: "id, slug, title, edition, year, cover_url, media_url, flipbook_dir, sort_order, editorial_status, updated_at",
    titleField: "title", searchColumns: ["title", "slug"],
    columns: [
      { key: "cover_url", label: "", kind: "image" }, { key: "edition", label: "Edição", sortable: true }, { key: "title", label: "Título", sortable: true },
      { key: "year", label: "Ano", sortable: true }, { key: "flipbook_dir", label: "Flipbook" }, { key: "editorial_status", label: "Situação", kind: "status" },
    ],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "sort_order", ascending: false },
    publicPath: (row) => `/revista/${row.slug}/`,
    description: "Os flipbooks existentes continuam hospedados na Vercel. PDFs removidos por erro 404 não devem ser recadastrados sem o arquivo real.",
    fields: [
      { key: "edition", label: "Número da edição", type: "number", required: true },
      { key: "year", label: "Ano", type: "number" },
      { key: "title", label: "Título", type: "text", required: true, maxLength: 200 },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "title", required: true },
      { key: "description", label: "Descrição", type: "textarea", maxLength: 2000, wide: true },
      { key: "cover_url", label: "Capa", type: "image", bucket: "magazine-media", entityType: "magazine", role: "cover" },
      { key: "media_url", label: "PDF da edição", type: "file", bucket: "magazine-media", entityType: "magazine", role: "pdf", accept: "application/pdf", help: "Envie somente o PDF real da edição." },
      { key: "flipbook_dir", label: "Pasta do flipbook (Vercel)", type: "text", maxLength: 200, help: "Ex.: /revista/flip-2025. Mantenha o valor existente." },
      { key: "flipbook_pages", label: "Páginas do flipbook", type: "number" },
      { key: "sort_order", label: "Ordem de exibição", type: "number", help: "Maior número aparece primeiro." },
    ],
  },

  podcasts: {
    key: "podcasts", path: "/admin/podcasts/", title: "Podcasts", singular: "episódio",
    table: "podcasts", permission: "content.manage", readPermission: "content.manage", csvPermission: "content.manage", publishPermission: "content.publish",
    select: "id, slug, title, guest, published_on, cover_url, editorial_status, updated_at",
    titleField: "title", searchColumns: ["title", "slug", "guest"],
    columns: [
      { key: "cover_url", label: "", kind: "image" }, { key: "title", label: "Título", sortable: true }, { key: "guest", label: "Convidado" },
      { key: "published_on", label: "Data", kind: "date", sortable: true }, { key: "editorial_status", label: "Situação", kind: "status" },
    ],
    filters: [STATUS_FILTER], workflow: true, orderBy: { column: "published_on", ascending: false },
    publicPath: (row) => `/podcast/${row.slug}/`,
    fields: [
      { key: "title", label: "Título", type: "text", required: true, maxLength: 200 },
      { key: "slug", label: "Endereço (slug)", type: "slug", slugFrom: "title", required: true },
      { key: "guest", label: "Convidado", type: "text", maxLength: 160 },
      { key: "public_episode.guestArea", label: "Área do convidado", type: "text", maxLength: 160 },
      { key: "description", label: "Descrição / tema", type: "textarea", maxLength: 2000, wide: true },
      { key: "published_on", label: "Data", type: "date" },
      { key: "duration", label: "Duração", type: "text", maxLength: 40, help: "Ex.: 42 min." },
      { key: "media_url", label: "Link do YouTube", type: "url", required: true, validate: youtubeCheck },
      { key: "cover_url", label: "Capa", type: "image", bucket: "podcast-media", entityType: "podcast", role: "cover" },
      { key: "related_professionals", label: "Profissionais relacionados", type: "uuids", ref: { table: "professionals", label: "name" } },
      { key: "related_organizations", label: "Estabelecimentos relacionados", type: "uuids", ref: { table: "organizations", label: "name" } },
    ],
  },

  pharmacy_shifts: {
    key: "pharmacy_shifts", path: "/admin/plantoes/", title: "Farmácias de plantão", singular: "plantão",
    table: "pharmacy_shifts", permission: "directory.manage", readPermission: "directory.read_private", csvPermission: "directory.manage",
    select: "id, starts_at, ends_at, source_url, verified_at, editorial_status, organization_id, organization:organizations(name, city_id)",
    editSelect: "*, organization:organizations(name)",
    titleField: "organization.name", searchColumns: [],
    columns: [
      { key: "organization.name", label: "Farmácia" }, { key: "starts_at", label: "Início", kind: "datetime", sortable: true },
      { key: "ends_at", label: "Fim", kind: "datetime", sortable: true }, { key: "verified_at", label: "Verificado em", kind: "date" },
      { key: "editorial_status", label: "Situação", kind: "status" },
    ],
    filters: [STATUS_FILTER, { key: "organization_id", label: "Farmácia", mode: "eq", ref: { table: "organizations", label: "name", filter: { column: "category", op: "ilike", value: "%farm%" } } }],
    workflow: true, orderBy: { column: "starts_at", ascending: false },
    description: "Cadastre somente escalas publicadas por fonte oficial (prefeitura, conselho ou a própria farmácia). Sem fonte confiável, não publique.",
    fields: [
      { key: "organization_id", label: "Farmácia", type: "fk", required: true, ref: { table: "organizations", label: "name", filter: { column: "category", op: "ilike", value: "%farm%" } } },
      { key: "starts_at", label: "Início do plantão", type: "datetime", required: true },
      { key: "ends_at", label: "Fim do plantão", type: "datetime", required: true },
      { key: "source_url", label: "Fonte oficial", type: "url", required: true, validate: urlCheck },
      { key: "verified_at", label: "Data de verificação", type: "date", required: true },
      { key: "notes", label: "Observações", type: "textarea", maxLength: 1000 },
    ],
  },

  health_events: {
    key: "health_events", path: "/admin/agenda/", title: "Agenda da saúde", singular: "evento",
    table: "health_events", permission: "content.manage", readPermission: "content.manage", csvPermission: "content.manage", publishPermission: "content.publish",
    select: "id, title, event_type, starts_at, ends_at, location, editorial_status, city_id, city:cities(name)",
    titleField: "title", searchColumns: ["title", "location", "organizer"],
    columns: [
      { key: "title", label: "Título", sortable: true }, { key: "event_type", label: "Tipo", kind: "badge" },
      { key: "starts_at", label: "Data", kind: "datetime", sortable: true }, { key: "location", label: "Local" },
      { key: "city.name", label: "Cidade" }, { key: "editorial_status", label: "Situação", kind: "status" },
    ],
    filters: [CITY_FILTER, STATUS_FILTER, { key: "event_type", label: "Tipo", mode: "eq", options: [
      { value: "vacinacao", label: "Vacinação" }, { value: "campanha", label: "Campanha preventiva" }, { value: "mutirao", label: "Mutirão" },
      { value: "palestra", label: "Palestra" }, { value: "evento", label: "Evento" }, { value: "acao-municipal", label: "Ação municipal" }, { value: "institucional", label: "Institucional" }] }],
    workflow: true, orderBy: { column: "starts_at", ascending: false },
    fields: [
      { key: "title", label: "Título", type: "text", required: true, maxLength: 200 },
      { key: "event_type", label: "Tipo", type: "select", required: true, options: [
        { value: "vacinacao", label: "Campanha de vacinação" }, { value: "campanha", label: "Campanha preventiva" }, { value: "mutirao", label: "Mutirão" },
        { value: "palestra", label: "Palestra" }, { value: "evento", label: "Evento" }, { value: "acao-municipal", label: "Ação municipal" }, { value: "institucional", label: "Evento institucional" }] },
      { key: "description", label: "Descrição", type: "textarea", maxLength: 3000, wide: true },
      { key: "city_id", label: "Cidade", type: "fk", ref: CITY_REF, required: true },
      { key: "location", label: "Local", type: "text", maxLength: 300 },
      { key: "starts_at", label: "Início", type: "datetime", required: true },
      { key: "ends_at", label: "Término", type: "datetime" },
      { key: "organizer", label: "Organizador", type: "text", maxLength: 200 },
      { key: "audience", label: "Público-alvo", type: "text", maxLength: 200 },
      { key: "source_url", label: "Fonte", type: "url", validate: urlCheck, help: "Página oficial que confirma o evento." },
      { key: "link_url", label: "Link para inscrição ou detalhes", type: "url", validate: urlCheck },
      { key: "image_url", label: "Imagem", type: "image", bucket: "article-media", entityType: "event", role: "image" },
    ],
  },

  advertisers: {
    key: "advertisers", path: "/admin/anunciantes/", title: "Anunciantes", singular: "anunciante",
    table: "advertisers", permission: "commercial.manage", readPermission: "commercial.manage", csvPermission: "commercial.manage",
    select: "id, name, contact_name, active, starts_on, ends_on, plan, plan_ref:commercial_plans(name), updated_at",
    titleField: "name", searchColumns: ["name", "contact_name", "contact_email"],
    columns: [
      { key: "name", label: "Anunciante", sortable: true }, { key: "contact_name", label: "Responsável" },
      { key: "plan_ref.name", label: "Plano" }, { key: "starts_on", label: "Início", kind: "date", sortable: true },
      { key: "ends_on", label: "Término", kind: "date", sortable: true }, { key: "active", label: "Ativo", kind: "bool" },
    ],
    filters: [{ key: "active", label: "Situação", mode: "bool", options: [{ value: "true", label: "Ativos" }, { value: "false", label: "Inativos" }] },
      { key: "plan_id", label: "Plano", mode: "eq", ref: { table: "commercial_plans", label: "name" } }, CITY_FILTER],
    workflow: false, orderBy: { column: "name", ascending: true }, defaults: { active: false },
    description: "Dados internos. Não registre preços, pagamentos ou contratos que não existam.",
    fields: [
      { key: "name", label: "Nome", type: "text", required: true, maxLength: 160, section: "Anunciante" },
      { key: "city_id", label: "Cidade", type: "fk", ref: CITY_REF, section: "Anunciante" },
      { key: "contact_name", label: "Responsável", type: "text", maxLength: 160, section: "Contato" },
      { key: "contact_email", label: "E-mail", type: "email", validate: emailCheck, section: "Contato" },
      { key: "contact_phone", label: "Telefone", type: "tel", maxLength: 40, section: "Contato" },
      { key: "plan_id", label: "Plano contratado", type: "fk", ref: { table: "commercial_plans", label: "name" }, section: "Contrato" },
      { key: "starts_on", label: "Início", type: "date", section: "Contrato" },
      { key: "ends_on", label: "Término", type: "date", section: "Contrato" },
      { key: "active", label: "Anunciante ativo", type: "boolean", section: "Contrato" },
      { key: "contracted_highlights", label: "Destaques contratados", type: "tags", section: "Contrato", help: "Ex.: destaque na página inicial, destaque na busca." },
      { key: "professionals", label: "Profissionais vinculados", type: "m2m", ref: { table: "professionals", label: "name" }, join: { table: "advertiser_professionals", self: "advertiser_id", other: "professional_id" }, section: "Vínculos" },
      { key: "organizations", label: "Estabelecimentos vinculados", type: "m2m", ref: { table: "organizations", label: "name" }, join: { table: "advertiser_organizations", self: "advertiser_id", other: "organization_id" }, section: "Vínculos" },
      { key: "internal_notes", label: "Observações internas", type: "textarea", maxLength: 5000, section: "Observações", wide: true },
    ],
  },

  commercial_plans: {
    key: "commercial_plans", path: "/admin/planos/", title: "Planos comerciais", singular: "plano",
    table: "commercial_plans", permission: "commercial.manage", readPermission: "commercial.manage",
    select: "id, name, benefits, active, updated_at",
    titleField: "name", searchColumns: ["name"],
    columns: [{ key: "name", label: "Plano", sortable: true }, { key: "benefits", label: "Benefícios" }, { key: "active", label: "Ativo", kind: "bool" }],
    filters: [], workflow: false, orderBy: { column: "name", ascending: true }, defaults: { active: true },
    description: "Planos configuráveis, sem preços. Valores e contratos são tratados fora do portal.",
    fields: [
      { key: "name", label: "Nome do plano", type: "text", required: true, maxLength: 80 },
      { key: "description", label: "Descrição", type: "textarea", maxLength: 2000, wide: true },
      { key: "benefits", label: "Benefícios", type: "list", help: "Um benefício por linha." },
      { key: "active", label: "Plano disponível", type: "boolean" },
    ],
  },
};

export type NavItem = { label: string; href: string; permission?: string | string[]; icon: string };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { label: "Visão geral", items: [
    { label: "Dashboard", href: "/admin/", icon: "LayoutDashboard" },
    { label: "Qualidade dos dados", href: "/admin/qualidade/", permission: "directory.read_private", icon: "ShieldCheck" },
  ] },
  { label: "Diretório", items: [
    { label: "Profissionais", href: "/admin/profissionais/", permission: "directory.read_private", icon: "Stethoscope" },
    { label: "Estabelecimentos", href: "/admin/estabelecimentos/", permission: "directory.read_private", icon: "Building2" },
    { label: "Especialidades", href: "/admin/especialidades/", permission: "directory.read_private", icon: "Tags" },
    { label: "Convênios", href: "/admin/convenios/", permission: "directory.read_private", icon: "BadgeCheck" },
    { label: "Cidades", href: "/admin/cidades/", permission: "directory.read_private", icon: "MapPin" },
  ] },
  { label: "Conteúdo", items: [
    { label: "Matérias", href: "/admin/materias/", permission: "content.manage", icon: "Newspaper" },
    { label: "Revistas", href: "/admin/revistas/", permission: "content.manage", icon: "BookOpen" },
    { label: "Podcasts", href: "/admin/podcasts/", permission: "content.manage", icon: "Mic" },
    { label: "Biblioteca de mídia", href: "/admin/midia/", permission: ["media.manage", "media.editorial", "media.commercial", "submissions.review"], icon: "Images" },
  ] },
  { label: "Utilidade pública", items: [
    { label: "Farmácias de plantão", href: "/admin/plantoes/", permission: "directory.read_private", icon: "Pill" },
    { label: "Agenda da saúde", href: "/admin/agenda/", permission: "content.manage", icon: "CalendarDays" },
    { label: "Serviços de emergência", href: "/admin/emergencia/", permission: "directory.read_private", icon: "Siren" },
  ] },
  { label: "Comercial", items: [
    { label: "Anunciantes", href: "/admin/anunciantes/", permission: "commercial.manage", icon: "Megaphone" },
    { label: "Planos comerciais", href: "/admin/planos/", permission: "commercial.manage", icon: "Layers" },
    { label: "Destaques", href: "/admin/destaques/", permission: ["commercial.highlights", "directory.manage"], icon: "Star" },
    { label: "Indicadores", href: "/admin/indicadores/", permission: ["directory.read_private", "content.manage", "commercial.read_metrics", "requests.review"], icon: "BarChart3" },
  ] },
  { label: "Atendimento", items: [
    { label: "Solicitações de inclusão", href: "/admin/solicitacoes/?tipo=inclusion", permission: "requests.review", icon: "Inbox" },
    { label: "Solicitações de atualização", href: "/admin/solicitacoes/?tipo=update", permission: "requests.review", icon: "RefreshCw" },
    { label: "Correções cadastrais", href: "/admin/solicitacoes/?tipo=correction", permission: "requests.review", icon: "PenLine" },
  ] },
  { label: "Configurações", items: [
    { label: "Usuários", href: "/admin/usuarios/", permission: "users.read", icon: "Users" },
    { label: "Permissões", href: "/admin/permissoes/", permission: "users.read", icon: "KeyRound" },
    { label: "Auditoria", href: "/admin/auditoria/", permission: "audit.read", icon: "ScrollText" },
    { label: "Configurações gerais", href: "/admin/configuracoes/", icon: "Settings" },
    { label: "Minha conta", href: "/minha-conta/", icon: "UserRound" },
  ] },
];

export function hasAny(permissions: string[], needed?: string | string[]): boolean {
  if (!needed) return true;
  const list = Array.isArray(needed) ? needed : [needed];
  return list.some((permission) => permissions.includes(permission));
}
