import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Política de Privacidade — Kambio",
};

export default function Privacidade() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1 text-legenda text-texto-secundario hover:text-principal"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar
      </Link>

      <h1 className="font-grotesk text-painel font-bold text-principal">
        Política de Privacidade
      </h1>
      <p className="mt-2 text-legenda text-texto-secundario">
        Última atualização: 22/12/2026 · Em conformidade com a LGPD (Lei
        13.709/2018)
      </p>

      <div className="mt-6 space-y-6 text-corpo text-texto">
        <Secao titulo="1. Quem trata os seus dados">
          <p>
            O Kambio é o <strong>controlador</strong> dos dados que você registra
            no aplicativo (dados da oficina, clientes, veículos, serviços,
            estoque e caixa). Tratamos esses dados para fazer o aplicativo
            funcionar para você. Contato do encarregado (DPO):{" "}
            <strong>contato@kambio.com.br</strong>.
          </p>
        </Secao>

        <Secao titulo="2. Dados que coletamos">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Cadastro:</strong> nome, e-mail, celular e senha (a senha é
              guardada de forma criptografada pelo nosso provedor de login).
            </li>
            <li>
              <strong>Da oficina e da operação:</strong> dados da empresa,
              clientes, veículos (placa, modelo), ordens de serviço, catálogo,
              estoque, custos, formas de pagamento e caixa — tudo que você
              registra para rodar o negócio.
            </li>
            <li>
              <strong>Voz:</strong> o áudio que você grava para registrar por
              voz (ver item 4).
            </li>
            <li>
              <strong>Técnicos de uso:</strong> dados de acesso e funcionamento
              (navegador, data/hora, erros), usados para segurança e para manter
              o serviço no ar.
            </li>
          </ul>
          <p className="mt-2">
            Não vendemos seus dados e não os usamos para publicidade.
          </p>
        </Secao>

        <Secao titulo="3. Para que usamos e com que base legal">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Executar o contrato</strong> (fornecer o aplicativo que
              você assinou): registrar serviços, calcular lucro, controlar
              estoque e caixa, cobrar a assinatura.
            </li>
            <li>
              <strong>Cumprir a lei</strong> (obrigação legal/regulatória):
              guardar o que a legislação exigir, como registros de pagamento.
            </li>
            <li>
              <strong>Legítimo interesse:</strong> segurança, prevenção a fraude
              e melhoria do serviço, sempre respeitando os seus direitos.
            </li>
            <li>
              <strong>Consentimento:</strong> envio de notificações no celular
              (push), que você ativa e pode desativar quando quiser.
            </li>
          </ul>
        </Secao>

        <Secao titulo="4. Registro por voz e a inteligência artificial">
          <p>
            Quando você usa o registro por voz, o áudio é enviado para a{" "}
            <strong>Groq</strong>, serviço de inteligência artificial que{" "}
            <strong>transcreve</strong> (fala → texto) e <strong>interpreta</strong>{" "}
            o que foi dito (texto → dados da ordem de serviço). A IA apenas
            interpreta — todo cálculo de dinheiro é feito pelo nosso servidor, e
            nada é salvo sem a sua confirmação na tela.
          </p>
          <p className="mt-2">
            <strong>O áudio é apagado logo após o processamento.</strong>{" "}
            Guardamos apenas a transcrição em texto, ligada à ordem de serviço.
            Ao usar a voz, você concorda com esse processamento.
          </p>
        </Secao>

        <Secao titulo="5. Serviços que usamos (operadores)">
          <p>Para funcionar, o Kambio se apoia em:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>
              <strong>Supabase</strong> — banco de dados, login e armazenamento
              de arquivos (ex.: logo da oficina).
            </li>
            <li>
              <strong>Vercel</strong> — hospedagem do aplicativo.
            </li>
            <li>
              <strong>Groq</strong> — inteligência artificial de voz
              (transcrição e interpretação).
            </li>
            <li>
              <strong>Stripe</strong> — processamento dos pagamentos da
              assinatura (os dados do cartão ficam com a Stripe, não conosco).
            </li>
            <li>
              <strong>Resend</strong> — envio de e-mails (convites, avisos,
              cobrança).
            </li>
          </ul>
          <p className="mt-2">
            Cada um trata apenas o necessário para o seu serviço. Alguns desses
            provedores podem processar dados <strong>fora do Brasil</strong>;
            nesses casos, a transferência é feita com as garantias previstas na
            LGPD.
          </p>
          <p className="mt-2">
            <strong>Nota fiscal (opcional):</strong> se a oficina ativar a
            integração de nota fiscal, o Kambio envia os dados da ordem de
            serviço <strong>entregue</strong> (apenas valores de venda — nunca
            custo nem lucro) para o <strong>sistema fiscal que a própria oficina
            escolheu e configurou</strong>, para que ele emita a nota. Esse
            sistema pode ser a <strong>Bling</strong> (quando a oficina conecta a
            conta dela) ou outro sistema contratado pela oficina; em qualquer
            caso ele é escolhido pela oficina e trata os dados sob a
            responsabilidade dela. Quando informado, o <strong>CPF/CNPJ do
            cliente</strong> vai junto, por ser dado obrigatório do destinatário
            da nota. A integração fica <strong>desligada</strong> até que a
            oficina a ative, e pode ser desligada a qualquer momento.
          </p>
        </Secao>

        <Secao titulo="6. Isolamento entre oficinas e suporte">
          <p>
            Cada oficina só acessa os próprios dados — o isolamento é garantido
            no banco de dados, não só na tela. Dentro da sua oficina, o
            funcionário tem acesso limitado (não vê custo nem lucro). O suporte
            do Kambio é feito pelo <strong>WhatsApp</strong>, sempre a pedido da
            própria oficina — a equipe do Kambio não acessa os dados da sua
            oficina.
          </p>
        </Secao>

        <Secao titulo="7. Por quanto tempo guardamos">
          <p>
            Mantemos os dados enquanto a sua conta existir. Após a exclusão, os
            dados são removidos de forma permanente, salvo o que a lei exigir
            guardar por mais tempo (por exemplo, registros fiscais de pagamento).
          </p>
        </Secao>

        <Secao titulo="8. Seus direitos (LGPD)">
          <p>Você pode, a qualquer momento:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>acessar e corrigir os seus dados;</li>
            <li>
              <strong>exportar</strong> os dados da sua oficina em arquivo;
            </li>
            <li>
              <strong>excluir</strong> a conta e os dados de forma permanente;
            </li>
            <li>revogar o consentimento (ex.: desligar as notificações).</li>
          </ul>
          <p className="mt-2">
            A exportação e a exclusão definitiva estão disponíveis na tela{" "}
            <em>Conta</em>. Para qualquer outra solicitação, fale com{" "}
            <strong>contato@kambio.com.br</strong>.
          </p>
        </Secao>

        <Secao titulo="9. Cookies">
          <p>
            Usamos apenas cookies essenciais para manter você conectado e o
            aplicativo funcionando com segurança. Não usamos cookies de
            publicidade nem de rastreamento para anúncios.
          </p>
        </Secao>

        <Secao titulo="10. Segurança">
          <p>
            Adotamos medidas técnicas para proteger seus dados, como controle de
            acesso por oficina, criptografia de senha e conexões seguras.
            Nenhum sistema é 100% imune, mas trabalhamos para reduzir riscos e
            avisar você em caso de incidente relevante.
          </p>
        </Secao>

        <Secao titulo="11. Alterações desta política">
          <p>
            Podemos atualizar esta política para refletir melhorias ou mudanças
            na lei. Quando isso acontecer, mudamos a data de “última
            atualização” no topo e, se for uma mudança importante, avisamos pelo
            aplicativo.
          </p>
        </Secao>

        <Secao titulo="12. Contato">
          <p>
            Para exercer seus direitos ou tirar dúvidas sobre privacidade:{" "}
            <strong>contato@kambio.com.br</strong>.
          </p>
        </Secao>
      </div>
    </main>
  );
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="font-grotesk text-corpo font-bold text-principal">
        {titulo}
      </h2>
      <div className="mt-1 leading-relaxed text-texto-secundario">
        {children}
      </div>
    </section>
  );
}
