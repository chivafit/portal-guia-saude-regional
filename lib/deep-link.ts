// Etapa 15: links do site abertos no app (App Links no Android, Universal Links no iOS).
// Converte o endereço do site no caminho interno do app; ignora qualquer outro domínio.
const HOSTS = new Set(["www.guiasaude.app.br", "guiasaude.app.br"]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,159}$/;
const PRIVATE = /^\/(admin|painel|minha-conta|login|recuperar-senha|redefinir-senha|confirmar-email)(\/|$)/;

export function deepLinkTarget(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !HOSTS.has(url.hostname)) return null;
  const path = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  // Perfis: a página do app mostra o perfil do pacote ou o publicado depois do build.
  const profile = path.match(/^\/profissionais\/([^/]+)\/$/);
  if (profile && SLUG.test(profile[1])) return `/perfil/?s=${profile[1]}`;
  // Áreas logadas e de recuperação de senha continuam no navegador (links de e-mail).
  if (PRIVATE.test(path)) return null;
  return `${path}${url.search}`;
}
