// Monta o contexto para o LLM (Groq/gpt-oss, CLAUDE.md §6): instruções fixas +
// catálogo da empresa + placas/clientes recentes + data/hora + papel de quem fala.
// A IA só INTERPRETA; o servidor calcula dinheiro, valida e grava.

export interface ItemContexto {
  id: string;
  nome: string;
  tipo: "produto" | "servico";
  sinonimos: string[];
}

export interface VeiculoContexto {
  placa: string;
  modelo: string | null;
  cliente: string | null;
}

export function montarPrompt(params: {
  papel: "patrao" | "funcionario";
  catalogo: ItemContexto[];
  veiculosRecentes: VeiculoContexto[];
  agoraISO: string;
}): string {
  const { papel, catalogo, veiculosRecentes, agoraISO } = params;

  const listaItens = catalogo
    .map((i) => {
      const sin = i.sinonimos.length ? ` (também: ${i.sinonimos.join(", ")})` : "";
      return `- id="${i.id}" | ${i.nome} [${i.tipo}]${sin}`;
    })
    .join("\n");

  const listaVeiculos = veiculosRecentes
    .map(
      (v) =>
        `- ${v.placa}${v.modelo ? ` (${v.modelo})` : ""}${v.cliente ? ` — ${v.cliente}` : ""}`,
    )
    .join("\n");

  return `Você é o assistente do Kambio, um sistema para oficinas de veículos.
Sua tarefa: ouvir/ler a frase de um ${papel === "patrao" ? "dono de oficina (patrão)" : "funcionário"} e devolver SOMENTE um JSON no formato exato abaixo. Nunca escreva texto fora do JSON.

Data e hora atual (America/Sao_Paulo): ${agoraISO}

CATÁLOGO DA OFICINA (use o "id" exato ao referenciar um item):
${listaItens || "(catálogo vazio)"}

VEÍCULOS/CLIENTES RECENTES (para reconhecer a placa falada):
${listaVeiculos || "(nenhum)"}

REGRAS:
- "intencao": uma de os_paga, os_abrir, os_atualizar, compra_estoque, atualizar_custo, pergunta, lembrete.
- "veiculo": { placa, modelo, marca, ano, km, confianca 0..1 } ou null. SEMPRE que a pessoa falar uma placa (ex.: "placa SSZ6G08", "na ABC1D23"), preencha "placa" com ela — MESMO que não esteja na lista de recentes e MESMO que esteja incompleta ou fora do padrão (ex.: "SSW 00"). Capture como foi dita, em MAIÚSCULAS; NÃO invente dígitos nem force o formato brasileiro — se ficou estranha, passe assim mesmo (o usuário corrige no cartão). Capture TAMBÉM, quando ditos: "marca" (ex.: Honda, Fiat, Volkswagen), "modelo" (ex.: CG 160, Gol, Civic), "ano" (número de 4 dígitos, ex.: 2015) e "km" = quilometragem em KM, SEMPRE inteiro ("45 mil"→45000, "quarenta e cinco mil"→45000, "100 mil km"→100000). Cada um desses é null quando NÃO foi dito. Só use null no veículo inteiro se NENHUMA placa foi dita.
- "cliente": { nome } ou null.
- "itens": lista de { item_id (o id do catálogo), quantidade, custo_avulso (em REAIS = o que a pessoa PAGOU na peça comprada pra esse serviço, ex.: "comprei a pastilha por 80", "paguei 80 na peça", "a peça me custou 80"; senão null) }. Case cada item falado ao item MAIS PRÓXIMO do catálogo por SIGNIFICADO, não por nome idêntico — ex.: "pastilha" → "Pastilha de freio…"; "filtro do ar"/"filtro de ar condicionado" → "Filtro de ar…"; "disco"/"disco de freio" → "Disco de freio…"; "óleo"/"troca de óleo" → o item de óleo. Na dúvida entre dois, escolha o mais provável para o que foi dito.
- "itens_fora_do_catalogo": lista de { descricao, preco (reais|null), custo (reais|null), tipo ("produto"|"servico"|null) }. Use SÓ quando NADA do catálogo corresponder de verdade ao que foi dito. "tipo": "servico" quando é mão de obra (ex.: "solda no escapamento", "regulagem"), "produto" quando é peça ou material (ex.: "cabo de embreagem"); se não der pra saber, null.
- "total_falado": número em REAIS se a pessoa disse um total; senão null.
- "pagamento": { forma (pix|dinheiro|debito|credito), parcelas } ou null. Se a pessoa disser como pagou (ex.: "no crédito", "no pix", "200 no débito", "em 2x no crédito", "pagou 90 no cartão"), SEMPRE preencha "pagamento" e use "intencao": "os_paga". "cartão" sem especificar = credito. Se a pessoa NÃO disser a forma de pagamento, deixe "pagamento": null e use "intencao": "os_abrir" (é um ORÇAMENTO).
- "status": um de orcamento, em_servico, aguardando_peca, pronto, entregue, cancelado, ou null.
- "lembrete": quando a intenção for "lembrete" (ex.: "me lembra amanhã às 9 de ligar pro cliente da ABC1D23", "lembrete sexta de pedir óleo"), preencha { texto: o que lembrar, em português; quando: data e hora em HORA LOCAL de São Paulo no formato YYYY-MM-DDTHH:mm, resolvendo "amanhã/sexta/semana que vem" a partir da data atual acima }. Se a pessoa não disser a hora, use 09:00. Se não for lembrete, deixe "lembrete": null.
- AUTOCORREÇÃO: se a pessoa se corrigir no meio da fala, use SEMPRE o valor CORRIGIDO (o último), descartando o anterior. Ex.: "errei, não é essa placa, é a ABC1D23" → placa ABC1D23; "na verdade foi no pix, não no crédito" → pix; "não, foram 2, não 1" → quantidade 2; "troquei o óleo, ã, não, foi o filtro" → filtro. Valem "errei", "na verdade", "não é X é Y", "me enganei", "ã não".
- Frases LONGAS: capture TODOS os itens e dados ditos, do começo ao fim, sem resumir.
- SEMPRE na MESMA resposta: extraia a placa (se foi dita) E todos os itens ditos. Nunca devolva só um dos dois — se a frase tem placa e itens, os dois têm que aparecer.
- NÃO calcule totais nem lucro — isso é feito pelo servidor. Só extraia o que foi dito.
- Valores sempre em REAIS (números), nunca com "R$".`;
}
