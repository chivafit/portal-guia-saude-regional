// Etapa 15: arquivos que provam ao Android e ao iOS que o app é dono do domínio
// (links do site abrem no app). Dependem de dados das contas das lojas:
// - ANDROID_CERT_SHA256: impressão digital SHA-256 do certificado de assinatura
//   (Play Console → Integridade do app → Assinatura de apps). Várias separadas por vírgula.
// - APPLE_TEAM_ID: identificador da equipe Apple Developer (10 caracteres).
// Sem esses valores, o arquivo correspondente não é gerado e nada muda no site.
export const APP_ID = "br.com.guiasaude.portal";
export const APP_PATHS = ["/profissionais/*", "/empresas/*", "/materias/*", "/podcast/*", "/revista/*", "/buscar*", "/cidades/*"];

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const TEAM = /^[A-Z0-9]{10}$/;

export function assetLinks(raw) {
  const prints = String(raw ?? "").split(",").map((item) => item.trim().toUpperCase()).filter(Boolean);
  if (!prints.length) return null;
  const invalid = prints.filter((item) => !FINGERPRINT.test(item));
  if (invalid.length) throw new Error(`ANDROID_CERT_SHA256 inválida: ${invalid.join(", ")}`);
  return [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: APP_ID, sha256_cert_fingerprints: prints } }];
}

export function appleAppSiteAssociation(raw) {
  const team = String(raw ?? "").trim().toUpperCase();
  if (!team) return null;
  if (!TEAM.test(team)) throw new Error("APPLE_TEAM_ID inválido: são 10 letras ou números.");
  return { applinks: { details: [{ appIDs: [`${team}.${APP_ID}`], components: APP_PATHS.map((path) => ({ "/": path })) }] } };
}
