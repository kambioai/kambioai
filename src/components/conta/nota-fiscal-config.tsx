"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { MODOS_FISCAIS, REGIMES_TRIBUTARIOS } from "@/lib/validacao/fiscal";
import {
  enviarTesteFiscal,
  gerarChavesFiscais,
  salvarConfigFiscal,
} from "@/server/fiscal";

const entradaClasse =
  "h-[52px] w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

export interface ConfigFiscalInicial {
  ativo: boolean;
  modo: "push" | "pull" | "ambos";
  webhookUrl: string | null;
  apiKeyPrefix: string | null;
  cnpj: string | null;
  inscricaoEstadual: string | null;
  inscricaoMunicipal: string | null;
  regimeTributario: "simples" | "presumido" | "real" | null;
  enderecoCep: string | null;
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoBairro: string | null;
  enderecoMunicipio: string | null;
  enderecoUf: string | null;
}

export function NotaFiscalConfig({ inicial }: { inicial: ConfigFiscalInicial }) {
  const router = useRouter();

  const [ativo, setAtivo] = useState(inicial.ativo);
  const [modo, setModo] = useState(inicial.modo);
  const [webhookUrl, setWebhookUrl] = useState(inicial.webhookUrl ?? "");
  const [cnpj, setCnpj] = useState(inicial.cnpj ?? "");
  const [ie, setIe] = useState(inicial.inscricaoEstadual ?? "");
  const [im, setIm] = useState(inicial.inscricaoMunicipal ?? "");
  const [regime, setRegime] = useState<
    "" | "simples" | "presumido" | "real"
  >(inicial.regimeTributario ?? "");
  const [cep, setCep] = useState(inicial.enderecoCep ?? "");
  const [logradouro, setLogradouro] = useState(inicial.enderecoLogradouro ?? "");
  const [numero, setNumero] = useState(inicial.enderecoNumero ?? "");
  const [bairro, setBairro] = useState(inicial.enderecoBairro ?? "");
  const [municipio, setMunicipio] = useState(inicial.enderecoMunicipio ?? "");
  const [uf, setUf] = useState(inicial.enderecoUf ?? "");

  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  // Chaves recém-geradas, mostradas UMA vez (depois some; só fica o prefixo).
  const [chaves, setChaves] = useState<{
    apiKey: string;
    segredoWebhook: string;
  } | null>(null);
  const [gerando, setGerando] = useState(false);

  const [testando, setTestando] = useState(false);
  const [resultadoTeste, setResultadoTeste] = useState<
    { ok: boolean; texto: string } | null
  >(null);

  async function salvar() {
    setErro(null);
    setSalvo(false);
    setOcupado(true);
    const r = await salvarConfigFiscal({
      ativo,
      modo,
      webhookUrl: webhookUrl || undefined,
      cnpj: cnpj || undefined,
      inscricaoEstadual: ie || undefined,
      inscricaoMunicipal: im || undefined,
      regimeTributario: regime || undefined,
      enderecoCep: cep || undefined,
      enderecoLogradouro: logradouro || undefined,
      enderecoNumero: numero || undefined,
      enderecoBairro: bairro || undefined,
      enderecoMunicipio: municipio || undefined,
      enderecoUf: uf || undefined,
    });
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setSalvo(true);
    router.refresh();
  }

  async function gerar() {
    if (
      inicial.apiKeyPrefix &&
      !window.confirm(
        "Gerar novas chaves invalida as atuais — seu sistema para de conectar até você atualizar lá. Continuar?",
      )
    ) {
      return;
    }
    setErro(null);
    setGerando(true);
    const r = await gerarChavesFiscais();
    setGerando(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setChaves({ apiKey: r.apiKey, segredoWebhook: r.segredoWebhook });
    router.refresh();
  }

  async function testar() {
    setResultadoTeste(null);
    setTestando(true);
    const r = await enviarTesteFiscal();
    setTestando(false);
    setResultadoTeste(
      r.ok
        ? { ok: true, texto: "Seu sistema recebeu o teste." }
        : { ok: false, texto: r.erro },
    );
  }

  return (
    <div className="space-y-5">
      <Cartao>
        <p className="text-corpo text-texto-secundario">
          A nota fiscal <strong className="text-texto">não é emitida aqui</strong>.
          O Kambio envia os dados da OS pronta (só valores de venda) pro sistema
          fiscal que você usa, e ele emite. Configure abaixo pra onde mandar.
        </p>
      </Cartao>

      <Cartao>
        <CartaoTitulo>Integração</CartaoTitulo>
        <div className="mt-2 space-y-4">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => setAtivo(e.target.checked)}
              className="h-5 w-5 rounded border-linha text-principal focus-visible:ring-2 focus-visible:ring-principal"
            />
            <span className="text-corpo text-texto">
              Ligar a integração de nota fiscal
            </span>
          </label>

          <Campo label="Como entregar os dados">
            <select
              value={modo}
              onChange={(e) =>
                setModo(e.target.value as "push" | "pull" | "ambos")
              }
              className={entradaClasse}
            >
              {MODOS_FISCAIS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.rotulo}
                </option>
              ))}
            </select>
          </Campo>

          <Campo label="URL do webhook do seu sistema (pro envio)">
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://seu-sistema.com/kambio/nota"
              inputMode="url"
              className={entradaClasse}
            />
          </Campo>
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo>Dados da oficina (emitente)</CartaoTitulo>
        <div className="mt-2 space-y-4">
          <Campo label="CNPJ">
            <input
              value={cnpj}
              onChange={(e) => setCnpj(e.target.value)}
              placeholder="00.000.000/0000-00"
              inputMode="numeric"
              className={entradaClasse}
            />
          </Campo>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo label="Inscrição estadual">
              <input
                value={ie}
                onChange={(e) => setIe(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
            <Campo label="Inscrição municipal">
              <input
                value={im}
                onChange={(e) => setIm(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
          </div>
          <Campo label="Regime tributário">
            <select
              value={regime}
              onChange={(e) => setRegime(e.target.value as typeof regime)}
              className={entradaClasse}
            >
              <option value="">Selecione…</option>
              {REGIMES_TRIBUTARIOS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.rotulo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Endereço">
            <input
              value={logradouro}
              onChange={(e) => setLogradouro(e.target.value)}
              placeholder="Rua / Avenida"
              className={entradaClasse}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-4">
            <Campo label="Número">
              <input
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
            <Campo label="CEP">
              <input
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                inputMode="numeric"
                className={entradaClasse}
              />
            </Campo>
          </div>
          <Campo label="Bairro">
            <input
              value={bairro}
              onChange={(e) => setBairro(e.target.value)}
              className={entradaClasse}
            />
          </Campo>
          <div className="grid grid-cols-[1fr_88px] gap-4">
            <Campo label="Município">
              <input
                value={municipio}
                onChange={(e) => setMunicipio(e.target.value)}
                className={entradaClasse}
              />
            </Campo>
            <Campo label="UF">
              <input
                value={uf}
                onChange={(e) => setUf(e.target.value.toUpperCase())}
                maxLength={2}
                placeholder="SP"
                className={entradaClasse}
              />
            </Campo>
          </div>
        </div>
      </Cartao>

      <Cartao>
        <CartaoTitulo>Chaves de acesso</CartaoTitulo>
        <p className="mt-1 text-legenda text-texto-secundario">
          A API key autentica seu sistema pra buscar os dados e devolver o número
          da nota. O segredo assina os envios. Guardamos só o hash — copie na
          hora que gerar.
        </p>

        {inicial.apiKeyPrefix && !chaves ? (
          <p className="mt-3 flex items-center gap-2 text-corpo text-texto">
            <ShieldCheck
              className="h-4 w-4 text-confirmado"
              aria-hidden="true"
            />
            Chave ativa: <code className="font-mono">{inicial.apiKeyPrefix}…</code>
          </p>
        ) : null}

        {chaves ? (
          <div className="mt-3 space-y-3 rounded-xl bg-atencao-fundo p-3">
            <p className="text-legenda font-medium text-atencao">
              Copie agora — não mostramos de novo.
            </p>
            <ChaveCopiavel rotulo="API key" valor={chaves.apiKey} />
            <ChaveCopiavel
              rotulo="Segredo do webhook"
              valor={chaves.segredoWebhook}
            />
            <Button
              variant="secundario"
              size="sm"
              onClick={() => setChaves(null)}
            >
              Já copiei
            </Button>
          </div>
        ) : (
          <Button
            variant="secundario"
            onClick={gerar}
            disabled={gerando}
            className="mt-3"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {gerando
              ? "Gerando…"
              : inicial.apiKeyPrefix
                ? "Gerar novas chaves"
                : "Gerar chaves"}
          </Button>
        )}
      </Cartao>

      <Cartao>
        <CartaoTitulo>Testar envio</CartaoTitulo>
        <p className="mt-1 text-legenda text-texto-secundario">
          Manda um aviso de teste pro seu webhook (salve a configuração antes).
        </p>
        {resultadoTeste ? (
          <p
            className={`mt-3 rounded-xl px-3 py-2 text-legenda ${
              resultadoTeste.ok
                ? "bg-confirmado/10 text-confirmado"
                : "bg-erro-fundo text-erro"
            }`}
          >
            {resultadoTeste.texto}
          </p>
        ) : null}
        <Button
          variant="secundario"
          onClick={testar}
          disabled={testando}
          className="mt-3"
        >
          {testando ? "Enviando teste…" : "Enviar teste"}
        </Button>
      </Cartao>

      {erro ? (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}
      {salvo ? (
        <p className="rounded-xl bg-confirmado/10 px-3 py-2 text-legenda text-confirmado">
          Configuração salva.
        </p>
      ) : null}

      <Button onClick={salvar} disabled={ocupado} className="w-full">
        {ocupado ? "Salvando…" : "Salvar"}
      </Button>
    </div>
  );
}

function ChaveCopiavel({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="space-y-1">
      <span className="block text-legenda font-medium text-texto">{rotulo}</span>
      <div className="flex gap-2">
        <input
          readOnly
          value={valor}
          aria-label={rotulo}
          className="h-11 w-full rounded-lg border border-linha bg-superficie px-2 font-mono text-legenda text-texto"
        />
        <Button
          variant="secundario"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(valor);
            setCopiado(true);
          }}
        >
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

function Campo({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-legenda font-medium text-texto">{label}</span>
      {children}
    </label>
  );
}
