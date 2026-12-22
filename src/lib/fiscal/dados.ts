// PLAN-9 Fase 3 — Leitura da config fiscal (server-side).
//
// Lê fiscal_config com a identidade do usuário (sob RLS: e_membro lê a config
// NÃO-secreta; segredo nem passa por aqui — vive em fiscal_segredos, só
// service-role). Usado pela página de configuração (Server Component).

import "server-only";

import { criarClienteServidor } from "@/lib/supabase/server";
import type { ModoFiscal, RegimeTributario } from "@/lib/validacao/fiscal";

export interface ConfigFiscalLida {
  ativo: boolean;
  /** Canal de emissão: "aberto" (integração webhook/API) ou "bling" (nativo). */
  provedor: "aberto" | "bling";
  modo: ModoFiscal;
  webhookUrl: string | null;
  /** Prefixo visível da API key (null = ainda não gerou chaves). */
  apiKeyPrefix: string | null;
  cnpj: string | null;
  inscricaoEstadual: string | null;
  inscricaoMunicipal: string | null;
  regimeTributario: RegimeTributario | null;
  enderecoCep: string | null;
  enderecoLogradouro: string | null;
  enderecoNumero: string | null;
  enderecoBairro: string | null;
  enderecoMunicipio: string | null;
  enderecoUf: string | null;
}

// Espelha o `EventoFiscalResumo` do cartão (src/lib/fiscal/cartao.ts) — o card é
// client e não pode importar deste módulo server-only; os campos têm que casar.
export interface EventoFiscalOS {
  status: "pendente" | "enviado" | "confirmado" | "erro" | "cancelado";
  tipo: "emissao" | "cancelamento";
  numero: string | null;
  serie: string | null;
  chaveAcesso: string | null;
  linkPdf: string | null;
  linkXml: string | null;
  /** Última resposta do sistema externo (motivo do erro, mensagem da nota). */
  mensagem: string | null;
}

/** Último evento fiscal de uma OS (pra mostrar o status). Lido sob RLS (membro). */
export async function lerEventoFiscalOS(
  osId: string,
): Promise<EventoFiscalOS | null> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("fiscal_eventos")
    .select(
      "status, tipo, numero_nota, serie, chave_acesso, link_pdf, link_xml, ultima_resposta",
    )
    .eq("os_id", osId)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    status: data.status,
    tipo: data.tipo,
    numero: data.numero_nota,
    serie: data.serie,
    chaveAcesso: data.chave_acesso,
    linkPdf: data.link_pdf,
    linkXml: data.link_xml,
    mensagem: data.ultima_resposta,
  };
}

/** Config atual da empresa do usuário, ou os defaults quando ainda não existe. */
export async function lerConfigFiscal(): Promise<ConfigFiscalLida> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("fiscal_config")
    .select(
      "ativo, provedor, modo, webhook_url, api_key_prefix, cnpj, inscricao_estadual, inscricao_municipal, regime_tributario, endereco_cep, endereco_logradouro, endereco_numero, endereco_bairro, endereco_municipio, endereco_uf",
    )
    .limit(1)
    .maybeSingle();

  if (!data) {
    return {
      ativo: false,
      provedor: "aberto",
      modo: "ambos",
      webhookUrl: null,
      apiKeyPrefix: null,
      cnpj: null,
      inscricaoEstadual: null,
      inscricaoMunicipal: null,
      regimeTributario: null,
      enderecoCep: null,
      enderecoLogradouro: null,
      enderecoNumero: null,
      enderecoBairro: null,
      enderecoMunicipio: null,
      enderecoUf: null,
    };
  }

  return {
    ativo: data.ativo,
    provedor: data.provedor === "bling" ? "bling" : "aberto",
    modo: data.modo,
    webhookUrl: data.webhook_url,
    apiKeyPrefix: data.api_key_prefix,
    cnpj: data.cnpj,
    inscricaoEstadual: data.inscricao_estadual,
    inscricaoMunicipal: data.inscricao_municipal,
    regimeTributario: (data.regime_tributario as RegimeTributario | null) ?? null,
    enderecoCep: data.endereco_cep,
    enderecoLogradouro: data.endereco_logradouro,
    enderecoNumero: data.endereco_numero,
    enderecoBairro: data.endereco_bairro,
    enderecoMunicipio: data.endereco_municipio,
    enderecoUf: data.endereco_uf,
  };
}
