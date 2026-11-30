"use client";

// Etapa 13: área do titular. Visão geral e as telas de perfil, fotos e plano.
// Tudo o que muda o guia vira solicitação para a equipe; o plano é somente leitura.
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Camera, ClipboardList, CreditCard, ListChecks, Send, UserRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/auth/messages";
import {
  REQUEST_FIELDS, REQUEST_STATUS, TARGET_LABEL, buildChanges, checkPhoto, profileGaps, submissionPath,
  targetKey, targetsOf, PHOTO_TYPES, type PublishedProfile, type RequestFieldKey, type Target,
} from "@/lib/auth/panel";
import { AuthShell, LoadingBlock, Notice, RequireAccess, SubmitButton, type AuthState } from "./AuthKit";
import { PlanSection } from "./PanelPlan";
import { ReportSection } from "./PanelReport";

type RequestRow = { id: string; target_type: string; status: string; created_at: string; review_note: string | null; attachments: unknown[] };

const NAV = [
  { href: "/painel/", label: "Visão geral" },
  { href: "/painel/perfil/", label: "Meu perfil" },
  { href: "/painel/fotos/", label: "Fotos" },
  { href: "/painel/plano/", label: "Meu plano" },
  { href: "/painel/relatorio/", label: "Relatório" },
];

function PanelNav({ current }: { current: string }) {
  return (
    <nav className="gs-panel-nav" aria-label="Seções do painel">
      {NAV.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined}>{item.label}</Link>
      ))}
    </nav>
  );
}

function PanelPage({ current, title, children }: { current: string; title: string; children: (state: AuthState, targets: Target[]) => ReactNode }) {
  return (
    <RequireAccess need="external">
      {(state) => {
        const targets = targetsOf(state.access);
        return (
          <AuthShell eyebrow="Meu painel" title={title} wide>
            <PanelNav current={current} />
            {children(state, targets)}
            <p className="gs-auth-links"><Link href="/minha-conta/">Minha conta</Link></p>
          </AuthShell>
        );
      }}
    </RequireAccess>
  );
}

function TargetSelect({ id, targets, value, onChange, filter }: {
  id: string; targets: Target[]; value: string; onChange: (value: string) => void; filter?: (target: Target) => boolean;
}) {
  const list = filter ? targets.filter(filter) : targets;
  return (
    <div className="gs-auth-field">
      <label htmlFor={id}>Cadastro</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {list.map((item) => <option key={targetKey(item)} value={targetKey(item)}>{TARGET_LABEL[item.type]} — {item.entity.name}</option>)}
      </select>
    </div>
  );
}

const findTarget = (targets: Target[], key: string) => targets.find((item) => targetKey(item) === key);

function useRequests() {
  const [requests, setRequests] = useState<RequestRow[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await getSupabase().from("profile_update_requests")
      .select("id, target_type, status, created_at, review_note, attachments").order("created_at", { ascending: false }).limit(20);
    setRequests((data ?? []) as RequestRow[]);
  }, []);
  useEffect(() => {
    let active = true;
    getSupabase().from("profile_update_requests")
      .select("id, target_type, status, created_at, review_note, attachments").order("created_at", { ascending: false }).limit(20)
      .then(({ data }) => { if (active) setRequests((data ?? []) as RequestRow[]); });
    return () => { active = false; };
  }, []);
  return { requests, reload: load };
}

function RequestHistory({ requests }: { requests: RequestRow[] | null }) {
  return (
    <section className="gs-auth-section" aria-labelledby="historico-title">
      <h2 id="historico-title"><ClipboardList size={18} aria-hidden="true" />Minhas solicitações</h2>
      {requests === null ? <LoadingBlock /> : requests.length ? (
        <ul className="gs-auth-list">
          {requests.map((item) => (
            <li key={item.id}>
              <span>{TARGET_LABEL[item.target_type as Target["type"]] ?? item.target_type}{Array.isArray(item.attachments) && item.attachments.length ? " · foto" : ""} · {new Date(item.created_at).toLocaleDateString("pt-BR")}</span>
              <span className={`gs-auth-badge is-${item.status}`}>{REQUEST_STATUS[item.status] ?? item.status}</span>
              {item.review_note ? <small>{item.review_note}</small> : null}
            </li>
          ))}
        </ul>
      ) : <p className="gs-auth-small">Nenhuma solicitação enviada.</p>}
    </section>
  );
}

/** Perfis publicados, para mostrar o que falta (mesma fonte que o app usa). */
function usePublishedProfiles() {
  const [profiles, setProfiles] = useState<Record<string, PublishedProfile> | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/app-data/profiles.json", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { profiles: {} }))
      .then((json) => { if (active) setProfiles(json?.profiles ?? {}); })
      .catch(() => { if (active) setProfiles({}); });
    return () => { active = false; };
  }, []);
  return profiles;
}

function GapsList({ targets }: { targets: Target[] }) {
  const profiles = usePublishedProfiles();
  const professionals = targets.filter((item) => item.type === "professional");
  if (!professionals.length) return null;
  return (
    <section className="gs-auth-section" aria-labelledby="pendencias-title">
      <h2 id="pendencias-title"><ListChecks size={18} aria-hidden="true" />O que falta no seu perfil</h2>
      {profiles === null ? <LoadingBlock /> : professionals.map(({ entity }) => {
        const gaps = profileGaps(entity.slug ? profiles[entity.slug] : undefined);
        return (
          <div key={entity.id}>
            <p className="gs-auth-small"><strong>{entity.name}</strong></p>
            {gaps.length ? <ul className="gs-panel-gaps">{gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
              : <p className="gs-auth-small">Perfil completo. Obrigado!</p>}
          </div>
        );
      })}
      <p className="gs-auth-small">Para completar, use <Link href="/painel/perfil/">Meu perfil</Link> ou <Link href="/painel/fotos/">Fotos</Link>.</p>
    </section>
  );
}

/* ------------------------------------------------------------- visão geral */

function Overview({ state, targets }: { state: AuthState; targets: Target[] }) {
  const { requests } = useRequests();
  const pending = requests?.filter((item) => item.status === "pending").length ?? 0;
  const hasAdvertiser = state.access.advertisers.length > 0;
  return (
    <>
      <section className="gs-auth-section" aria-labelledby="cadastros-title">
        <h2 id="cadastros-title">Cadastros vinculados</h2>
        <ul className="gs-auth-grid">
          {targets.map(({ type, entity }) => (
            <li key={`${type}:${entity.id}`}>
              <strong>{entity.name}</strong>
              <small>{TARGET_LABEL[type]}{entity.plan ? ` · Plano: ${entity.plan}` : ""}{entity.published === false ? " · Ainda não publicado" : ""}</small>
              {type === "professional" && entity.slug && entity.published ? <Link href={`/profissionais/${entity.slug}/`}>Ver no guia</Link> : null}
              {type === "organization" && entity.slug && entity.published ? <Link href={`/empresas/${entity.slug}/`}>Ver no guia</Link> : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="gs-auth-section" aria-labelledby="atalhos-title">
        <h2 id="atalhos-title">O que você pode fazer</h2>
        <ul className="gs-panel-cards">
          <li><Link href="/painel/perfil/"><UserRound size={20} aria-hidden="true" /><strong>Meu perfil</strong><small>Pedir alteração de contato, endereço, horário e serviços</small></Link></li>
          <li><Link href="/painel/fotos/"><Camera size={20} aria-hidden="true" /><strong>Fotos</strong><small>Enviar foto ou logotipo para moderação</small></Link></li>
          <li><Link href="/painel/plano/"><CreditCard size={20} aria-hidden="true" /><strong>Meu plano</strong><small>{hasAdvertiser ? "Contrato, benefícios e pagamentos" : "Plano e benefícios do seu cadastro"}</small></Link></li>
          <li><a href="#historico-title"><ClipboardList size={20} aria-hidden="true" /><strong>Solicitações</strong><small>{pending ? `${pending} em análise` : "Nenhuma em análise"}</small></a></li>
        </ul>
        <p className="gs-auth-small">Veja quantas vezes seu perfil foi visto e contatado em <Link href="/painel/relatorio/">Relatório</Link>.</p>
      </section>
      <GapsList targets={targets} />
      <RequestHistory requests={requests} />
    </>
  );
}

/* ------------------------------------------------------------------ perfil */

function ProfileForm({ state, targets }: { state: AuthState; targets: Target[] }) {
  const { requests, reload } = useRequests();
  const [target, setTarget] = useState(targets[0] ? targetKey(targets[0]) : "");
  const [values, setValues] = useState<Partial<Record<RequestFieldKey, string>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(""); setSuccess("");
    const changes = buildChanges(values);
    const chosen = findTarget(targets, target);
    if (!chosen) { setError("Escolha o cadastro."); return; }
    if (!Object.keys(changes).length) { setError("Preencha ao menos um campo para solicitar a alteração."); return; }
    setLoading(true);
    const { error: insertError } = await getSupabase().from("profile_update_requests").insert({
      requester_id: state.access.user_id, target_type: chosen.type, target_id: chosen.entity.id, changes,
    });
    setLoading(false);
    if (insertError) { setError(translateAuthError(insertError)); return; }
    setValues({});
    setSuccess("Solicitação enviada. A equipe do Guia Saúde analisa antes de publicar.");
    reload();
  }

  return (
    <>
      <section className="gs-auth-section" aria-labelledby="solicitar-title">
        <h2 id="solicitar-title"><Send size={18} aria-hidden="true" />Solicitar alteração</h2>
        <p className="gs-auth-small">Preencha só o que muda. Nada aparece no guia antes da aprovação da equipe.</p>
        {targets.length ? (
          <form className="gs-auth-form" onSubmit={submit} noValidate>
            <Notice tone="error">{error}</Notice>
            <Notice tone="success">{success}</Notice>
            <TargetSelect id="req-target" targets={targets} value={target} onChange={setTarget} />
            {REQUEST_FIELDS.map((field) => (
              <div className="gs-auth-field" key={field.key}>
                <label htmlFor={`req-${field.key}`}>{field.label}</label>
                {field.kind === "long" ? (
                  <textarea id={`req-${field.key}`} rows={4} maxLength={field.max} value={values[field.key] ?? ""}
                    onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))} />
                ) : (
                  <input id={`req-${field.key}`} type={field.kind === "tel" ? "tel" : "text"} inputMode={field.kind === "tel" ? "tel" : undefined}
                    maxLength={field.max} value={values[field.key] ?? ""}
                    onChange={(event) => setValues((prev) => ({ ...prev, [field.key]: event.target.value }))} />
                )}
              </div>
            ))}
            <SubmitButton loading={loading}>Enviar solicitação</SubmitButton>
          </form>
        ) : <p className="gs-auth-small">Nenhum cadastro vinculado à sua conta.</p>}
      </section>
      <GapsList targets={targets} />
      <RequestHistory requests={requests} />
    </>
  );
}

/* ------------------------------------------------------------------- fotos */

function PhotoForm({ state, targets }: { state: AuthState; targets: Target[] }) {
  const { requests, reload } = useRequests();
  // Fotos e logotipos são do perfil profissional ou do estabelecimento.
  const eligible = targets.filter((item) => item.type !== "advertiser");
  const [target, setTarget] = useState(eligible[0] ? targetKey(eligible[0]) : "");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const canSend = state.access.permissions.includes("submissions.create");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(""); setSuccess("");
    const chosen = findTarget(targets, target);
    if (!chosen || !file || !state.access.user_id) { setError("Escolha o cadastro e a imagem."); return; }
    const invalid = checkPhoto(file);
    if (invalid) { setError(invalid); return; }
    if (!consent) { setError("Confirme a autorização de uso da imagem."); return; }
    setLoading(true);
    const path = submissionPath(state.access.user_id, chosen, file.type);
    const supabase = getSupabase();
    const { error: uploadError } = await supabase.storage.from("media-submissions").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) { setLoading(false); setError(translateAuthError(uploadError)); return; }
    const { error: insertError } = await supabase.from("profile_update_requests").insert({
      requester_id: state.access.user_id, target_type: chosen.type, target_id: chosen.entity.id,
      changes: { photo: chosen.type === "organization" ? "Novo logotipo ou foto do estabelecimento" : "Nova foto do perfil", image_consent: "Autorizo o Guia Saúde a publicar esta imagem no guia e nos aplicativos." },
      attachments: [{ bucket: "media-submissions", path, type: file.type, size: file.size }],
    });
    setLoading(false);
    if (insertError) { setError(translateAuthError(insertError)); return; }
    setFile(null); setConsent(false);
    (event.target as HTMLFormElement).reset();
    setSuccess("Imagem enviada para moderação. Ela aparece no guia depois da aprovação da equipe.");
    reload();
  }

  return (
    <>
      <section className="gs-auth-section" aria-labelledby="fotos-title">
        <h2 id="fotos-title"><Camera size={18} aria-hidden="true" />Enviar foto ou logotipo</h2>
        <p className="gs-auth-small">JPG, PNG ou WebP, até 5 MB. Prefira foto de rosto, de frente, com fundo neutro. O arquivo fica privado até a aprovação.</p>
        {!canSend ? <Notice tone="info">Sua conta ainda não pode enviar arquivos. Fale com a equipe do Guia Saúde.</Notice> : eligible.length ? (
          <form className="gs-auth-form" onSubmit={submit} noValidate>
            <Notice tone="error">{error}</Notice>
            <Notice tone="success">{success}</Notice>
            <TargetSelect id="photo-target" targets={eligible} value={target} onChange={setTarget} />
            <div className="gs-auth-field">
              <label htmlFor="photo-file">Imagem</label>
              <input id="photo-file" type="file" accept={PHOTO_TYPES.join(",")} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </div>
            <label className="gs-panel-check" htmlFor="photo-consent">
              <input id="photo-consent" type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              <span>Sou a pessoa da foto ou tenho autorização dela, e autorizo o Guia Saúde a publicar esta imagem no guia e nos aplicativos.</span>
            </label>
            <SubmitButton loading={loading}>Enviar para moderação</SubmitButton>
          </form>
        ) : <p className="gs-auth-small">Fotos são enviadas para perfis profissionais e estabelecimentos. Sua conta não tem nenhum desses vinculado.</p>}
      </section>
      <RequestHistory requests={requests} />
    </>
  );
}

export function PanelScreen() {
  return <PanelPage current="/painel/" title="Seus cadastros no Guia Saúde">{(state, targets) => <Overview state={state} targets={targets} />}</PanelPage>;
}
export function PanelProfileScreen() {
  return <PanelPage current="/painel/perfil/" title="Meu perfil">{(state, targets) => <ProfileForm state={state} targets={targets} />}</PanelPage>;
}
export function PanelPhotosScreen() {
  return <PanelPage current="/painel/fotos/" title="Fotos e logotipo">{(state, targets) => <PhotoForm state={state} targets={targets} />}</PanelPage>;
}
export function PanelPlanScreen() {
  return <PanelPage current="/painel/plano/" title="Meu plano">{(state) => <PlanSection state={state} />}</PanelPage>;
}
export function PanelReportScreen() {
  return <PanelPage current="/painel/relatorio/" title="Relatório de desempenho">{() => <ReportSection />}</PanelPage>;
}
