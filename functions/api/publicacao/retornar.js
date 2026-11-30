const LAB_HOST = "portal-guia-saude-regional.pages.dev";
const LAB_PROJECT = "portal-guia-saude-regional";
const LAB_ACCOUNT = "82af5f257875dd9abdb28332b73efff7";
const LAB_BRANCH = "codex/central-publicacao-hospedada";
const OFFICIAL_SUPABASE = "mzhoocsabzcfrcyuhjoa";
const DEPLOYMENT_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

function reply(status, payload) {
  return Response.json(payload, { status, headers: { "cache-control": "no-store" } });
}

async function cloudflare(env, suffix, method = "GET") {
  const url = `https://api.cloudflare.com/client/v4/accounts/${LAB_ACCOUNT}/pages/projects/${LAB_PROJECT}${suffix}`;
  const response = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${env.CENTRAL_LAB_PAGES_TOKEN}` },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  const payload = await response.json();
  if (!response.ok || payload.success !== true) throw new Error("Resposta inválida da Cloudflare.");
  return payload.result;
}

export async function onRequestPost({ request, env }) {
  if (new URL(request.url).hostname !== LAB_HOST || request.headers.get("origin") !== `https://${LAB_HOST}`) {
    return reply(403, { error: "Origem fora do laboratório." });
  }
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return reply(401, { error: "Entre no painel de laboratório." });
  const ref = env.CENTRAL_LAB_SUPABASE_REF;
  const key = env.CENTRAL_LAB_SUPABASE_PUBLISHABLE_KEY;
  if (!/^[a-z0-9]{20}$/.test(ref ?? "") || ref === OFFICIAL_SUPABASE ||
      !key?.startsWith("sb_publishable_") || !env.CENTRAL_LAB_PAGES_TOKEN) {
    return reply(503, { error: "Autenticação isolada do laboratório indisponível." });
  }
  try {
    const response = await fetch(`https://${ref}.supabase.co/rest/v1/rpc/my_access`, {
      method: "POST",
      headers: { authorization: auth, apikey: key, "content-type": "application/json" },
      body: "{}",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return reply(401, { error: "Sessão do laboratório inválida." });
    const access = await response.json();
    if (!access.authenticated || access.status !== "active" ||
        !access.permissions?.includes("content.publish") ||
        !access.roles?.some(role => role.role === "superadmin" && role.city_id === null) ||
        (access.mfa_required && access.aal !== "aal2")) {
      return reply(403, { error: "Sem permissão de recuperação." });
    }

    const body = await request.json().catch(() => null);
    const id = body?.deploymentId;
    if (typeof id !== "string" || !DEPLOYMENT_ID.test(id)) {
      return reply(400, { error: "Informe uma versão válida." });
    }
    const deployment = await cloudflare(env, `/deployments/${id}`);
    if (deployment?.id !== id || deployment.environment !== "production" ||
        deployment.deployment_trigger?.metadata?.branch !== LAB_BRANCH ||
        deployment.latest_stage?.status !== "success") {
      return reply(409, { error: "A versão não está habilitada para recuperação." });
    }

    const project = await cloudflare(env, "");
    if (!Array.isArray(project?.domains) || !project.domains.includes(LAB_HOST) ||
        project.domains.some(domain => domain !== LAB_HOST)) {
      return reply(409, { error: "O projeto possui domínios fora do laboratório." });
    }
    const restored = await cloudflare(env, `/deployments/${id}/rollback`, "POST");
    if (restored?.id !== id) throw new Error("Retorno ainda não confirmado.");
    return reply(200, { deploymentId: id });
  } catch {
    return reply(502, { error: "A recuperação não pôde ser confirmada no Cloudflare." });
  }
}
