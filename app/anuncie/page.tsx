import { ArrowRight, BadgeCheck, Building2, BookOpen, LayoutTemplate, Megaphone, MessageCircle, Mic2, Newspaper, Stethoscope } from "lucide-react";
import { CommercialProposalForm } from "@/components/CommercialProposalForm";
import { pageMetadata } from "@/lib/seo";
import s from "./anuncie.module.css";

export const metadata = pageMetadata(
  "Anuncie no Guia Saúde | Divulgação regional em saúde",
  "Conheça oportunidades de divulgação para profissionais, clínicas, empresas e marcas no portal, podcast e Revista Guia Saúde.",
  "/anuncie",
);

const whatsapp = "https://wa.me/5537999474443?text=Ol%C3%A1%21%20Conheci%20as%20op%C3%A7%C3%B5es%20de%20divulga%C3%A7%C3%A3o%20pelo%20site%20do%20Guia%20Sa%C3%BAde%20e%20gostaria%20de%20receber%20uma%20proposta.%0A%0ANome%3A%0AProfiss%C3%A3o%20ou%20empresa%3A%0ACidade%3A%0AFormato%20de%20interesse%3A%0AO%20que%20desejo%20divulgar%3A";

const formats = [
  [BadgeCheck, "Perfil em destaque", "Profissionais, clínicas e serviços podem receber maior visibilidade dentro da busca e do diretório, com identificação clara de destaque.", "Quem já possui ou deseja criar um perfil no Guia Saúde.", "Tenho interesse"],
  [LayoutTemplate, "Banner no portal", "Sua campanha pode aparecer em posições selecionadas da página inicial, páginas de conteúdo ou áreas relacionadas à cidade.", "Campanhas, inaugurações, serviços, eventos e reconhecimento de marca.", "Tenho interesse"],
  [Newspaper, "Conteúdo patrocinado", "Matérias e entrevistas desenvolvidas em parceria com profissionais ou marcas, sempre identificadas como conteúdo patrocinado.", "Apresentar projetos, serviços e campanhas educativas com mais contexto.", "Conhecer o formato"],
  [Mic2, "Podcast Conexão Saúde", "Possibilidade de apoio institucional, presença de marca ou participação editorial, conforme tema, disponibilidade e avaliação da equipe.", "Marcas, profissionais e projetos relacionados à saúde regional.", "Conhecer oportunidades"],
  [BookOpen, "Revista Guia Saúde", "Presença publicitária e oportunidades editoriais nas edições da Revista Guia Saúde, conforme disponibilidade.", "Profissionais, clínicas, empresas e marcas da área da saúde.", "Anunciar na revista"],
] as const;

const steps = [
  ["1", "Conte o que deseja divulgar", "Informe sua profissão ou empresa, objetivo, formato de interesse e período desejado."],
  ["2", "Receba uma proposta", "A equipe apresenta os formatos disponíveis, prazos, condições e valores."],
  ["3", "Aprove o material", "Após a aprovação da proposta e da peça, a publicação é programada."],
  ["4", "Campanha publicada", "O conteúdo entra no ar na data combinada e permanece pelo período contratado."],
];

const plans = [
  ["Gratuito", "Informações essenciais", ["Nome e especialidade", "Endereço e contato básico", "Presença na busca orgânica"]],
  ["Essencial", "Perfil personalizado", ["Benefícios do gratuito", "Apresentação e galeria", "Canais de contato e redes sociais"]],
  ["Destaque", "Visibilidade publicitária", ["Benefícios do Essencial", "Espaços patrocinados identificados", "Relatórios conforme disponibilidade"]],
  ["Premium", "Presença multicanal", ["Benefícios do Destaque", "Divulgação em canais selecionados", "Condições comerciais na revista"]],
] as const;

const transparency = [
  "Perfis em destaque não representam classificação de qualidade.",
  "Conteúdo patrocinado não substitui orientação profissional.",
  "A publicidade não interfere na independência editorial do portal.",
  "Participações editoriais dependem de avaliação e disponibilidade.",
];

const faq = [
  ["O Guia Saúde garante resultados?", "Não. O Guia Saúde oferece espaços de divulgação e presença de marca, mas não garante contatos, pacientes, vendas, visualizações ou resultados comerciais."],
  ["Preciso ter um perfil cadastrado?", "Para utilizar o formato de perfil em destaque, é necessário possuir um perfil no Guia Saúde. Outros formatos podem ser contratados conforme disponibilidade."],
  ["Por quanto tempo o anúncio fica disponível?", "O período depende do formato contratado e é informado na proposta."],
  ["Como conteúdos patrocinados são identificados?", "Matérias, apoios e conteúdos comerciais recebem identificação visível, como “Conteúdo patrocinado” ou “Apoio de marca”."],
];

export default function AdvertisePage() {
  return <main className={s.page}>
    <div className={s.wrap}>
      <section className={s.hero}>
        <span className={s.pill}><i aria-hidden="true" />Para profissionais e empresas de saúde</span>
        <h1 className={s.display}>Seja encontrado por quem <em>procura saúde</em> na região.</h1>
        <p className={s.lead}>Divulgue seu consultório, clínica ou marca no app, no portal, no Podcast Conexão Saúde e na Revista Guia Saúde.</p>
        <div className={s.ctas}>
          <a className={`${s.btn} ${s.primary}`} href="#proposta">Solicitar proposta <ArrowRight size={17} aria-hidden="true" /></a>
          <a className={`${s.btn} ${s.outline}`} href="#formatos">Ver formatos</a>
        </div>
      </section>

      <section className={s.paths} aria-label="Caminhos comerciais">
        <article className={s.path}>
          <span className={s.iconBox}><Stethoscope size={22} aria-hidden="true" /></span>
          <h2>Sou profissional, clínica ou serviço de saúde</h2>
          <p>Quero apresentar meu trabalho, facilitar o acesso às minhas informações ou destacar meu perfil no Guia Saúde.</p>
          <small>Perfil profissional · Perfil de clínica ou serviço · Perfil em destaque · Podcast · Revista</small>
          <a href="#formatos-profissionais">Ver opções para profissionais <ArrowRight size={15} aria-hidden="true" /></a>
        </article>
        <article className={`${s.path} ${s.pathDark}`}>
          <span className={s.iconBox}><Megaphone size={22} aria-hidden="true" /></span>
          <h2>Sou empresa ou marca</h2>
          <p>Quero divulgar uma campanha, produto, projeto, evento ou serviço relacionado à saúde e ao bem-estar.</p>
          <small>Banner no portal · Conteúdo patrocinado · Apoio ao podcast · Publicidade na revista</small>
          <a href="#formatos-marcas">Ver opções para marcas <ArrowRight size={15} aria-hidden="true" /></a>
        </article>
      </section>

      <section id="formatos" className={s.section}>
        <p className={s.eyebrow}>Formatos</p>
        <h2 className={s.h2}>Onde sua marca aparece</h2>
        <p className={s.sub}>Valores conforme formato, período e disponibilidade.</p>
        <div className={s.grid3}>
          {formats.map(([Icon, title, text, ideal, cta], index) => <article key={title} id={index === 0 ? "formatos-profissionais" : index === 1 ? "formatos-marcas" : undefined} className={s.tile}>
            <span className={s.iconBox}><Icon size={20} aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{text}</p>
            <small><b>Indicado para:</b> {ideal}</small>
            <a href="#proposta">{cta} <ArrowRight size={14} aria-hidden="true" /></a>
          </article>)}
          <article className={`${s.tile} ${s.tileSoft}`}>
            <h3>Não sabe qual escolher?</h3>
            <p>Conte seu objetivo e a equipe indica o formato certo.</p>
            <a href={whatsapp} target="_blank" rel="noreferrer">Falar com a equipe <ArrowRight size={14} aria-hidden="true" /></a>
          </article>
        </div>
      </section>

      <section id="planos" className={s.section} aria-labelledby="planos-titulo">
        <p className={s.eyebrow}>Presença digital</p>
        <h2 className={s.h2} id="planos-titulo">Escolha a presença que faz sentido para você</h2>
        <p className={s.sub}>Modalidades propostas para profissionais. Benefícios, valores e disponibilidade são confirmados na proposta comercial.</p>
        <div className={s.grid4}>
          {plans.map(([name, subtitle, benefits]) => <article key={name} className={s.tile}>
            <h3>{name}</h3>
            <p>{subtitle}</p>
            <ul>{benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
            <a href="#proposta">Consultar condições <ArrowRight size={14} aria-hidden="true" /></a>
          </article>)}
        </div>
        <div className={s.banner}>
          <span className={s.iconBox}><Building2 size={20} aria-hidden="true" /></span>
          <div><h3>Planos para empresas e patrocinadores</h3><p>Clínicas, hospitais, laboratórios, farmácias e marcas podem solicitar propostas institucionais e campanhas combinadas no portal, revista, podcast, Instagram e aplicativos, conforme disponibilidade.</p></div>
          <a href="#proposta">Solicitar proposta</a>
        </div>
        <div className={s.banner}>
          <span className={s.iconBox}><BadgeCheck size={20} aria-hidden="true" /></span>
          <div><h3>Programa Profissionais Fundadores</h3><p>Registre seu interesse em condições especiais de lançamento. A inscrição não implica contratação nem garante disponibilidade.</p></div>
          <a href="#proposta">Registrar interesse</a>
        </div>
      </section>

      <section id="como-funciona" className={s.section}>
        <p className={s.eyebrow}>Como funciona</p>
        <h2 className={s.h2}>Da proposta à publicação</h2>
        <ol className={s.steps}>{steps.map(([number, title, text]) => <li key={number}><span>{number}</span><b>{title}</b><p>{text}</p></li>)}</ol>
      </section>

      <section className={`${s.section} ${s.split}`}>
        <div>
          <p className={s.eyebrow}>Transparência</p>
          <h2 className={s.h2}>Publicidade identificada com clareza</h2>
          <p className={s.sub}>Anúncios, apoios e conteúdos patrocinados são identificados de forma transparente. Os materiais passam por análise antes da publicação e devem respeitar as regras aplicáveis à comunicação em saúde.</p>
          <ul className={s.checks}>{transparency.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
        <div>
          <p className={s.eyebrow}>Dúvidas frequentes</p>
          <h2 className={s.h2}>Antes de solicitar sua proposta</h2>
          <div className={s.faq}>{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
        </div>
      </section>

      <section id="proposta" className={s.proposal}>
        <div className={s.proposalCopy}>
          <p className={s.eyebrowLight}>Proposta sem compromisso</p>
          <h2>Vamos montar a divulgação certa para você.</h2>
          <p>Conte o que deseja apresentar. A equipe responde com formatos, prazos e valores.</p>
          <p className={s.alt}><MessageCircle size={16} aria-hidden="true" /> Prefere conversar? <a href={whatsapp} target="_blank" rel="noreferrer">Chame no WhatsApp</a></p>
        </div>
        <CommercialProposalForm />
      </section>
    </div>
  </main>;
}
