import { LegalPage } from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("Política de Privacidade", "Como o Guia Saúde trata dados no portal e nos aplicativos.", "/privacidade");

// Versão aprovada em 01/12/2026 (etapas 14 e 15: medição de uso e favoritos sincronizados).
export default function PrivacyPage() {
  return (
    <LegalPage eyebrow="Privacidade" title="Política de Privacidade" intro="Transparência sobre os dados tratados pelo Guia Saúde no portal e nos aplicativos. Atualizada em 1º de dezembro de 2026.">
      <h2>Quais dados recebemos</h2>
      <p>Quando você usa nossos formulários, podemos receber nome, dados de contato, cidade, atividade profissional e a mensagem enviada por você.</p>

      <h2>Medição de uso do portal</h2>
      <p>Para entender quais páginas e serviços são mais procurados e melhorar o Guia Saúde, contamos de forma agregada as páginas visitadas, os cliques em botões de contato (telefone, WhatsApp, mapa), as buscas realizadas e indicadores de velocidade das páginas. Essa medição não usa cookies, não cria identificador do visitante e não guarda endereço IP, tipo de aparelho ou navegador. Termos de busca que contenham números de telefone ou documentos são descartados.</p>
      <p>Os dados são tratados com base no legítimo interesse (art. 7º, IX, da LGPD), ficam na infraestrutura contratada pelo Guia Saúde para hospedar o portal e não são vendidos nem compartilhados com terceiros para outras finalidades. Os registros diários são apagados após 90 dias, e os totais consolidados são mantidos por até 5 anos.</p>
      <p>Se o seu navegador enviar o sinal &quot;não rastrear&quot; (Do Not Track ou Global Privacy Control), nenhuma medição é feita. Profissionais e anunciantes veem apenas os totais do próprio cadastro.</p>

      <h2>Favoritos no aplicativo e no site</h2>
      <p>Os perfis marcados como favoritos ficam armazenados no aparelho ou navegador utilizado. Se você não entrar em uma conta, o Guia Saúde não recebe essa lista.</p>
      <p>Se você entrar em uma conta do Guia Saúde, a lista também é guardada na sua conta para aparecer em todos os seus aparelhos. Somente você tem acesso a ela, e você pode remover qualquer favorito a qualquer momento. A lista é apagada quando a conta é excluída.</p>

      <h2>Contas de profissionais, estabelecimentos e anunciantes</h2>
      <p>As contas são criadas somente por convite da equipe do Guia Saúde. Para elas, tratamos o e-mail, o nome, os vínculos com os cadastros, as solicitações de alteração, as fotos enviadas para moderação e, para anunciantes, os dados do contrato e dos pagamentos. Esses dados são usados para manter o cadastro, cumprir o contrato e prestar contas ao titular. Fotos enviadas ficam privadas até a aprovação da equipe e só são publicadas com a autorização de uso de imagem dada no envio.</p>

      <h2>Para que usamos</h2>
      <p>Usamos os dados enviados para responder solicitações, analisar inclusões ou correções cadastrais, enviar propostas quando solicitadas, administrar contratos e melhorar o portal. Não vendemos dados pessoais.</p>

      <h2>Compartilhamento e retenção</h2>
      <p>Os dados são acessados apenas pela equipe responsável pelo Guia Saúde e pelos provedores que hospedam o portal, na medida necessária para operá-lo. São mantidos pelo tempo necessário para atender a solicitação, cumprir o contrato e obrigações aplicáveis.</p>

      <h2>Seus direitos</h2>
      <p>Você pode solicitar acesso, correção ou exclusão dos seus dados, inclusive a exclusão da conta, pelo e-mail <a href="mailto:rmproguia@gmail.com">rmproguia@gmail.com</a> ou, se tiver conta, pela área <a href="/minha-conta/">Minha conta</a>.</p>
    </LegalPage>
  );
}
