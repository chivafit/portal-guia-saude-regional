"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bold, FileText, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Pilcrow, Plus, Quote, Trash2, Upload, X,
} from "lucide-react";
import type { Field } from "@/lib/admin/resources";
import { fromLocalInput, slugify, toLocalInput } from "@/lib/admin/format";
import { htmlToText, sanitizeHtml } from "@/lib/admin/sanitize";
import { formatBytes, uploadAsset, validateFile, type MediaAsset } from "@/lib/admin/media";
import { getSupabase } from "@/lib/supabase/client";
import { useOptions } from "./AdminShell";
import { Badge, Button, EmptyState, Modal, Skeleton, Tabs, errorMessage, useToast } from "./ui";

export function FieldShell({ field, error, children, htmlFor }: { field: Pick<Field, "label" | "help" | "required" | "wide">; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={`ga-field${field.wide ? " is-wide" : ""}${error ? " has-error" : ""}`}>
      <div className="ga-field-label">
        <label htmlFor={htmlFor}>{field.label}</label>
        {field.required ? <span className="ga-required" aria-hidden="true">*</span> : null}
      </div>
      {children}
      {error ? <small className="ga-field-error" role="alert">{error}</small> : field.help ? <small className="ga-field-help">{field.help}</small> : null}
    </div>
  );
}

/* --------------------------------------------------------- tags/lista */

function TagsInput({ id, value, onChange, disabled }: { id: string; value: string[]; onChange: (value: string[]) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const items = draft.split(",").map((item) => item.trim()).filter(Boolean);
    if (items.length) onChange([...new Set([...value, ...items])]);
    setDraft("");
  };
  return (
    <div className="ga-tags">
      <ul aria-label="Itens">
        {value.map((item) => (
          <li key={item}><span>{item}</span>{disabled ? null : <button type="button" aria-label={`Remover ${item}`} onClick={() => onChange(value.filter((other) => other !== item))}><X size={14} aria-hidden="true" /></button>}</li>
        ))}
      </ul>
      {disabled ? null : (
        <input id={id} value={draft} placeholder="Digite e pressione Enter" onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(); } }} onBlur={add} />
      )}
    </div>
  );
}

/* ---------------------------------------------------- relação (multi) */

export function RefMulti({ id, field, value, onChange, disabled }: { id: string; field: Field; value: string[]; onChange: (value: string[]) => void; disabled?: boolean }) {
  const options = useOptions(field.ref?.table, field.ref?.label, field.ref?.filter);
  const [query, setQuery] = useState("");
  const labels = useMemo(() => new Map(options.map((option) => [option.value, option.label])), [options]);
  const filtered = options.filter((option) => !value.includes(option.value) && option.label.toLowerCase().includes(query.toLowerCase())).slice(0, 30);
  return (
    <div className="ga-refmulti">
      <ul className="ga-chips" aria-label="Selecionados">
        {value.length ? value.map((item) => (
          <li key={item}>
            <span>{labels.get(item) ?? "…"}</span>
            {disabled ? null : <button type="button" aria-label={`Remover ${labels.get(item) ?? item}`} onClick={() => onChange(value.filter((other) => other !== item))}><X size={14} aria-hidden="true" /></button>}
          </li>
        )) : <li className="ga-muted">Nenhum selecionado.</li>}
      </ul>
      {disabled ? null : (
        <>
          <input id={id} type="search" value={query} placeholder="Buscar para adicionar…" onChange={(event) => setQuery(event.target.value)} />
          {query ? (
            <ul className="ga-ref-options" role="listbox" aria-label="Opções">
              {filtered.length ? filtered.map((option) => (
                <li key={option.value}><button type="button" role="option" aria-selected="false" onClick={() => { onChange([...value, option.value]); setQuery(""); }}><Plus size={14} aria-hidden="true" />{option.label}</button></li>
              )) : <li className="ga-muted">Nada encontrado.</li>}
            </ul>
          ) : null}
        </>
      )}
    </div>
  );
}

/* --------------------------------------------------------- locais */

type Location = { name?: string; address?: string; phone?: string; phoneLabel?: string; mapHref?: string; whatsappHref?: string };

function LocationsEditor({ value, onChange, disabled }: { value: Location[]; onChange: (value: Location[]) => void; disabled?: boolean }) {
  const update = (index: number, key: keyof Location, next: string) => onChange(value.map((item, i) => (i === index ? { ...item, [key]: next } : item)));
  return (
    <div className="ga-locations">
      {value.length ? value.map((item, index) => (
        <fieldset key={index} className="ga-location" disabled={disabled}>
          <legend>Local {index + 1}</legend>
          <label>Nome<input value={item.name ?? ""} onChange={(event) => update(index, "name", event.target.value)} maxLength={200} /></label>
          <label>Endereço<input value={item.address ?? ""} onChange={(event) => update(index, "address", event.target.value)} maxLength={300} /></label>
          <label>Telefone<input value={item.phone ?? ""} onChange={(event) => update(index, "phone", event.target.value)} maxLength={40} inputMode="tel" /></label>
          <label>Link do mapa<input value={item.mapHref ?? ""} onChange={(event) => update(index, "mapHref", event.target.value)} maxLength={500} inputMode="url" /></label>
          {disabled ? null : <Button size="sm" variant="ghost" onClick={() => onChange(value.filter((_, i) => i !== index))}><Trash2 size={14} aria-hidden="true" />Remover local</Button>}
        </fieldset>
      )) : <p className="ga-muted">Nenhum local cadastrado.</p>}
      {disabled ? null : <Button size="sm" onClick={() => onChange([...value, { name: "", address: "", phone: "", phoneLabel: "", mapHref: "", whatsappHref: "" }])}><Plus size={14} aria-hidden="true" />Adicionar local</Button>}
    </div>
  );
}

/* ---------------------------------------------------- biblioteca */

/** O tipo do arquivo atende ao `accept` do campo? (sem `accept`, só imagens). Aceita "image/*". */
export function mimeAccepted(mime: string, accept?: string): boolean {
  const tokens = (accept ?? "image/*").split(",").map((token) => token.trim().toLowerCase()).filter(Boolean);
  const type = mime.toLowerCase();
  return tokens.some((token) => (token.endsWith("/*") ? type.startsWith(token.slice(0, -1)) : type === token));
}

export function MediaPicker({ open, onClose, onPick, bucket, entityType, entitySlug, role, accept }: {
  open: boolean; onClose: () => void; onPick: (asset: MediaAsset) => void; bucket: string; entityType: string; entitySlug: string; role: string; accept?: string;
}) {
  const toast = useToast();
  const [tab, setTab] = useState("upload");
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState<{ key: string; rows: MediaAsset[] }>({ key: "", rows: [] });
  const [busy, setBusy] = useState(false);
  const [alt, setAlt] = useState("");
  const listKey = open && tab === "library" ? `${bucket}:${query}` : "";

  useEffect(() => {
    if (!listKey) return;
    let active = true;
    let request = getSupabase().from("media_assets").select("*").eq("bucket", bucket).eq("status", "approved").order("created_at", { ascending: false }).limit(60);
    if (query.trim()) request = request.ilike("entity_slug", `%${slugify(query)}%`);
    // Só oferece arquivos do tipo aceito pelo campo (ex.: a capa não recebe o PDF da revista).
    Promise.resolve(request).then(({ data }) => active && setAssets({ key: listKey, rows: ((data ?? []) as MediaAsset[]).filter((asset) => mimeAccepted(asset.mime_type, accept)) }));
    return () => {
      active = false;
    };
  }, [listKey, bucket, query, accept]);

  function pick(asset: MediaAsset) {
    if (asset.status !== "approved") {
      toast("error", "Só arquivos aprovados podem ser usados.");
      return;
    }
    if (!mimeAccepted(asset.mime_type, accept)) {
      toast("error", "Este tipo de arquivo não é aceito neste campo.");
      return;
    }
    onPick(asset);
    onClose();
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    const problem = validateFile(file, bucket) ?? (mimeAccepted(file.type, accept ?? "image/webp,image/jpeg,image/png,image/avif,image/svg+xml") ? null : "Este tipo de arquivo não é aceito neste campo.");
    if (problem) {
      toast("error", problem);
      return;
    }
    setBusy(true);
    try {
      const { asset, duplicate } = await uploadAsset({ file, bucket, entityType, entitySlug, role, altText: alt });
      toast(duplicate ? "info" : "success", duplicate ? "Este arquivo já existe na biblioteca; o mesmo arquivo foi reutilizado." : "Arquivo enviado.");
      pick(asset);
    } catch (error) {
      toast("error", errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const rows = assets.key === listKey ? assets.rows : null;
  return (
    <Modal title="Selecionar arquivo" open={open} onClose={onClose} wide>
      <Tabs label="Origem do arquivo" active={tab} onChange={setTab} tabs={[{ key: "upload", label: "Enviar novo" }, { key: "library", label: "Biblioteca" }]} />
      {tab === "upload" ? (
        <div className="ga-upload">
          <label className="ga-field">
            <span>Texto alternativo (descrição da imagem)</span>
            <input value={alt} onChange={(event) => setAlt(event.target.value)} maxLength={200} placeholder="Ex.: Fachada da clínica na Rua…" />
          </label>
          <label className="ga-dropzone">
            <Upload size={22} aria-hidden="true" />
            <span>{busy ? "Enviando…" : "Escolher arquivo"}</span>
            <small>Pasta: {bucket}/{entitySlug || "geral"} · o arquivo fica público após o envio.</small>
            <input type="file" accept={accept ?? "image/webp,image/jpeg,image/png,image/avif"} disabled={busy} onChange={(event) => upload(event.target.files?.[0])} />
          </label>
        </div>
      ) : (
        <div className="ga-library">
          <input type="search" placeholder="Filtrar pelo cadastro (slug)…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Filtrar biblioteca" />
          {rows === null ? <Skeleton rows={4} /> : rows.length ? (
            <ul className="ga-media-grid">
              {rows.map((asset) => (
                <li key={asset.id}>
                  <button type="button" onClick={() => pick(asset)}>
                    {asset.mime_type.startsWith("image/") && asset.public_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.public_url} alt={asset.alt_text ?? ""} loading="lazy" />
                    ) : <FileText size={32} aria-hidden="true" />}
                    <span>{asset.entity_slug}</span>
                    <small>{asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ""}{formatBytes(asset.bytes)}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Nada na biblioteca para este filtro." />}
        </div>
      )}
    </Modal>
  );
}

function ImageField({ field, value, onChange, entitySlug, disabled, multiple }: { field: Field; value: string | string[]; onChange: (value: unknown) => void; entitySlug: string; disabled?: boolean; multiple?: boolean }) {
  const [open, setOpen] = useState(false);
  const list = multiple ? (value as string[]) : value ? [value as string] : [];
  const isFile = field.type === "file";
  return (
    <div className="ga-image-field">
      {list.length ? (
        <ul className="ga-image-list">
          {list.map((url) => (
            <li key={url}>
              {isFile ? <a href={url} target="_blank" rel="noreferrer"><FileText size={20} aria-hidden="true" />Abrir arquivo</a> : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url.startsWith("/") ? url : url} alt="" loading="lazy" />
              )}
              {disabled ? null : <Button size="sm" variant="ghost" onClick={() => onChange(multiple ? list.filter((item) => item !== url) : "")}><Trash2 size={14} aria-hidden="true" />Remover</Button>}
            </li>
          ))}
        </ul>
      ) : <p className="ga-muted">{isFile ? "Nenhum arquivo." : "Nenhuma imagem."}</p>}
      {disabled ? null : (
        <Button size="sm" onClick={() => setOpen(true)}><ImagePlus size={14} aria-hidden="true" />{list.length && !multiple ? "Substituir" : "Selecionar ou enviar"}</Button>
      )}
      <MediaPicker open={open} onClose={() => setOpen(false)} bucket={field.bucket ?? "article-media"} entityType={field.entityType ?? "general"}
        entitySlug={entitySlug} role={field.role ?? "image"} accept={field.accept}
        onPick={(asset) => asset.public_url && onChange(multiple ? [...list, asset.public_url] : asset.public_url)} />
      {list.length && !multiple && !isFile ? <small className="ga-field-help">A imagem anterior continua guardada na biblioteca (sem exclusão).</small> : null}
    </div>
  );
}

/* --------------------------------------------------- editor de texto */

const RTE_TOOLS: { key: string; label: string; icon: ReactNode; command?: string; arg?: string }[] = [
  { key: "p", label: "Parágrafo", icon: <Pilcrow size={16} />, command: "formatBlock", arg: "<p>" },
  { key: "h2", label: "Título de seção", icon: <Heading2 size={16} />, command: "formatBlock", arg: "<h2>" },
  { key: "h3", label: "Subtítulo de seção", icon: <Heading3 size={16} />, command: "formatBlock", arg: "<h3>" },
  { key: "bold", label: "Negrito", icon: <Bold size={16} />, command: "bold" },
  { key: "italic", label: "Itálico", icon: <Italic size={16} />, command: "italic" },
  { key: "ul", label: "Lista", icon: <List size={16} />, command: "insertUnorderedList" },
  { key: "ol", label: "Lista numerada", icon: <ListOrdered size={16} />, command: "insertOrderedList" },
  { key: "quote", label: "Citação", icon: <Quote size={16} />, command: "formatBlock", arg: "<blockquote>" },
  { key: "link", label: "Link", icon: <Link2 size={16} /> },
  { key: "image", label: "Imagem", icon: <ImagePlus size={16} /> },
];

function RichTextEditor({ id, value, onChange, entitySlug, disabled }: { id: string; value: string; onChange: (value: string) => void; entitySlug: string; disabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [picker, setPicker] = useState(false);
  const plainText = htmlToText(sanitizeHtml(value)).trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  useEffect(() => {
    const element = ref.current;
    if (!element || value === last.current) return;
    element.innerHTML = sanitizeHtml(value);
    last.current = value;
  }, [value, preview]);

  const emit = () => {
    const html = ref.current?.innerHTML ?? "";
    last.current = html;
    onChange(html);
  };
  const exec = (command: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    emit();
  };
  const link = () => {
    const url = window.prompt("Endereço do link (https://…)");
    if (url) exec("createLink", url);
  };
  const handle = (key: string) => {
    if (key === "link") link();
    else if (key === "image") setPicker(true);
    else {
      const tool = RTE_TOOLS.find((item) => item.key === key);
      if (tool?.command) exec(tool.command, tool.arg);
    }
  };
  return (
    <div className="ga-rte">
      <div className="ga-rte-toolbar" role="toolbar" aria-label="Formatação" aria-controls={id}>
        {disabled ? null : RTE_TOOLS.map((tool) => (
          <button key={tool.key} type="button" title={tool.label} aria-label={tool.label} onMouseDown={(event) => event.preventDefault()} onClick={() => handle(tool.key)} disabled={preview}>{tool.icon}</button>
        ))}
        <button type="button" className="ga-rte-toggle" aria-pressed={preview} onClick={() => { last.current = null; setPreview((value) => !value); }}>{preview ? (disabled ? "Voltar ao texto" : "Editar") : "Pré-visualizar"}</button>
      </div>
      {preview ? (
        <div className="ga-rte-preview ga-prose" dangerouslySetInnerHTML={{ __html: sanitizeHtml(value) }} />
      ) : (
        <div id={id} ref={ref} className="ga-rte-area ga-prose" contentEditable={!disabled} suppressContentEditableWarning role="textbox"
          aria-multiline="true" aria-label="Corpo da matéria" onInput={emit} onBlur={emit}
          onPaste={(event) => {
            event.preventDefault();
            if (disabled) return;
            const html = event.clipboardData.getData("text/html");
            const text = event.clipboardData.getData("text/plain");
            document.execCommand("insertHTML", false, html ? sanitizeHtml(html) : text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] as string).replace(/\n/g, "<br>"));
            emit();
          }} />
      )}
      <div className="ga-rte-summary"><span>{wordCount.toLocaleString("pt-BR")} {wordCount === 1 ? "palavra" : "palavras"}</span><span>{preview ? "Prévia do conteúdo" : disabled ? "Somente leitura" : "Editor de conteúdo"}</span></div>
      <MediaPicker open={picker} onClose={() => setPicker(false)} bucket="article-media" entityType="article" entitySlug={entitySlug} role="image"
        onPick={(asset) => asset.public_url && exec("insertHTML", `<img src="${asset.public_url}" alt="${(asset.alt_text ?? "").replace(/"/g, "&quot;")}" />`)} />
    </div>
  );
}

/* ----------------------------------------------------- dispatcher */

export function FieldInput({ field, value, onChange, values, error, disabled, slugLocked, onUnlockSlug }: {
  field: Field; value: unknown; onChange: (value: unknown) => void; values: Record<string, unknown>; error?: string; disabled?: boolean;
  slugLocked?: boolean; onUnlockSlug?: () => void;
}) {
  const id = useId();
  const options = useOptions(field.type === "fk" ? field.ref?.table : undefined, field.ref?.label, field.ref?.filter);
  const entitySlug = String(values.slug ?? "") || slugify(String(values.name ?? values.title ?? ""));
  const common = { id, disabled, "aria-invalid": error ? true : undefined, "aria-required": field.required || undefined } as const;
  let input: ReactNode;
  switch (field.type) {
    case "textarea":
      input = <textarea {...common} rows={field.maxLength && field.maxLength > 1000 ? 8 : 4} maxLength={field.maxLength} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} />;
      break;
    case "number":
      input = <input {...common} type="number" value={value === null || value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))} />;
      break;
    case "money":
      input = <input {...common} type="number" inputMode="decimal" min={0} step="0.01" value={value === null || value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? null : Math.round(Number(event.target.value) * 100) / 100)} />;
      break;
    case "boolean":
      input = <label className="ga-switch"><input {...common} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span>{value ? "Sim" : "Não"}</span></label>;
      break;
    case "select":
      input = (
        <select {...common} value={String(value ?? "")} onChange={(event) => onChange(event.target.value || null)}>
          {field.options?.some((option) => option.value === "") ? null : <option value="">Selecione…</option>}
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          {value && !field.options?.some((option) => option.value === value) ? <option value={String(value)}>{String(value)}</option> : null}
        </select>
      );
      break;
    case "fk":
      input = (
        <select {...common} value={String(value ?? "")} onChange={(event) => onChange(event.target.value || null)}>
          <option value="">Selecione…</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      );
      break;
    case "date":
      input = <input {...common} type="date" value={String(value ?? "").slice(0, 10)} onChange={(event) => onChange(event.target.value || null)} />;
      break;
    case "datetime":
      input = <input {...common} type="datetime-local" value={toLocalInput(value as string)} onChange={(event) => onChange(fromLocalInput(event.target.value))} />;
      break;
    case "slug":
      input = (
        <div className="ga-slug">
          <span className="ga-slug-prefix" aria-hidden="true">/</span>
          <input {...common} value={String(value ?? "")} disabled={disabled || slugLocked} onChange={(event) => onChange(slugify(event.target.value))} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
          {slugLocked && !disabled ? <Button size="sm" variant="ghost" onClick={onUnlockSlug}>Alterar endereço</Button> : null}
        </div>
      );
      break;
    case "tags":
      input = <TagsInput id={id} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} disabled={disabled} />;
      break;
    case "list":
      input = (
        <textarea {...common} rows={4} value={Array.isArray(value) ? (value as string[]).join("\n") : String(value ?? "")}
          onChange={(event) => onChange(event.target.value.split("\n").map((line) => line.replace(/\s+$/, "")))} />
      );
      break;
    case "image":
    case "file":
      input = <ImageField field={field} value={String(value ?? "")} onChange={onChange} entitySlug={entitySlug} disabled={disabled} />;
      break;
    case "images":
      input = <ImageField field={field} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} entitySlug={entitySlug} disabled={disabled} multiple />;
      break;
    case "richtext":
      input = <RichTextEditor id={id} value={String(value ?? "")} onChange={onChange} entitySlug={entitySlug} disabled={disabled} />;
      break;
    case "uuids":
    case "m2m":
      input = <RefMulti id={id} field={field} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} disabled={disabled} />;
      break;
    case "locations":
      input = <LocationsEditor value={Array.isArray(value) ? (value as Location[]) : []} onChange={onChange} disabled={disabled} />;
      break;
    case "readonly":
      input = <p className="ga-readonly">{value === null || value === undefined || value === "" ? "—" : field.key === "featured_kind" ? (value === "commercial" ? <Badge tone="warn">Comercial</Badge> : <Badge tone="info">Editorial</Badge>) : String(value)}</p>;
      break;
    default:
      input = (
        <input {...common} type={field.type === "url" ? "url" : field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"}
          inputMode={field.type === "tel" ? "tel" : field.type === "url" ? "url" : undefined}
          maxLength={field.maxLength} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} />
      );
  }
  return <FieldShell field={field} error={error} htmlFor={["boolean", "tags", "locations", "readonly", "image", "images", "file"].includes(field.type) ? undefined : id}>{input}</FieldShell>;
}
