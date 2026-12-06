import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Termos de uso — Kambio",
};

export default function Termos() {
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
        Termos de uso
      </h1>
      <p className="mt-2 text-legenda text-texto-secundario">
        Última atualização: 06/12/2026
      </p>

      <div className="mt-6 space-y-6 text-corpo text-texto">
        <Secao titulo="1. O que é o Kambio">
          <p>
            O Kambio é um aplicativo para oficinas registrarem serviços,
            estoque, caixa e lucro — inclusive pela voz. O serviço é oferecido
            por assinatura mensal. Ao criar uma conta e usar o aplicativo, você
            concorda com estes termos.
          </p>
        </Secao>

        <Secao titulo="2. Conta e uso">
          <p>
            Você é responsável por manter a senha em segurança e pelo uso da
            conta pela sua equipe. Cada oficina só acessa os próprios dados. O
            funcionário tem acesso limitado (não vê custo nem lucro), definido
            pelo dono. Os dados que você registra devem ser verdadeiros.
          </p>
        </Secao>

        <Secao titulo="3. Uso aceitável">
          <p>Ao usar o Kambio, você concorda em não:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>usar o serviço para fins ilegais ou para enganar terceiros;</li>
            <li>
              tentar burlar o isolamento entre oficinas, o controle de acesso ou
              a cobrança;
            </li>
            <li>
              sobrecarregar, copiar ou acessar o sistema de forma automatizada
              sem autorização.
            </li>
          </ul>
        </Secao>

        <Secao titulo="4. Assinatura e pagamento">
          <p>
            A cobrança é mensal, no cartão, processada pela Stripe. Em caso de
            falta de pagamento, o acesso pode ser reduzido a somente leitura e
            depois bloqueado, conforme avisado no app. Ao regularizar, o acesso
            volta. Você pode cancelar a qualquer momento pelo portal de
            pagamento; o acesso segue até o fim do período já pago.
          </p>
        </Secao>

        <Secao titulo="5. Registro por voz e a IA">
          <p>
            O registro por voz usa inteligência artificial apenas para{" "}
            <strong>interpretar</strong> o que foi dito. Todo cálculo de dinheiro
            é feito pelo servidor, e nada é salvo sem a sua confirmação num
            cartão na tela. A IA pode errar — por isso a confirmação é
            obrigatória. O tratamento do áudio está descrito na{" "}
            <Link href="/privacidade" className="text-principal underline">
              Política de Privacidade
            </Link>
            .
          </p>
        </Secao>

        <Secao titulo="6. Seus dados são seus">
          <p>
            Os dados que você registra (oficina, clientes, veículos, serviços,
            estoque e caixa) são seus. Você pode exportá-los e excluí-los pela
            tela <em>Conta</em>. Usamos esses dados apenas para fornecer o
            serviço, conforme a Política de Privacidade.
          </p>
        </Secao>

        <Secao titulo="7. Comprovantes não são nota fiscal">
          <p>
            Os PDFs de orçamento, ordem de serviço e recibo de entrega gerados
            pelo Kambio são <strong>comprovantes visuais</strong> para o seu
            controle e o do cliente. <strong>Não</strong> substituem nota fiscal
            e não têm validade fiscal. A emissão de notas fiscais é
            responsabilidade da sua oficina, junto aos órgãos competentes.
          </p>
        </Secao>

        <Secao titulo="8. Disponibilidade">
          <p>
            Fazemos o possível para manter o serviço no ar, mas pode haver
            manutenções e indisponibilidades. Na medida permitida em lei, não
            nos responsabilizamos por perdas decorrentes de interrupções fora do
            nosso controle.
          </p>
        </Secao>

        <Secao titulo="9. Cancelamento e encerramento">
          <p>
            Você pode cancelar a assinatura quando quiser. Podemos suspender ou
            encerrar contas que violem estes termos ou a lei, avisando sempre que
            possível. Após o encerramento, os dados seguem a regra de retenção da
            Política de Privacidade.
          </p>
        </Secao>

        <Secao titulo="10. Privacidade">
          <p>
            O tratamento dos seus dados segue a nossa{" "}
            <Link href="/privacidade" className="text-principal underline">
              Política de Privacidade
            </Link>
            , em conformidade com a LGPD.
          </p>
        </Secao>

        <Secao titulo="11. Alterações destes termos">
          <p>
            Podemos atualizar estes termos. Quando isso acontecer, mudamos a data
            de “última atualização” acima e, se for uma mudança importante,
            avisamos pelo aplicativo. Continuar usando o Kambio após a mudança
            significa que você concorda com os novos termos.
          </p>
        </Secao>

        <Secao titulo="12. Lei aplicável">
          <p>
            Estes termos são regidos pelas leis do Brasil. Eventuais questões
            serão resolvidas no foro do domicílio do contratante, salvo
            disposição legal em contrário.
          </p>
        </Secao>

        <Secao titulo="13. Contato">
          <p>Dúvidas sobre estes termos: contato@kambio.com.br.</p>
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
