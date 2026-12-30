import type { ItemDocumento, OSDocumento } from "@/lib/os/documento";
import type { OficinaDocumento } from "@/lib/pdf/comprovante";

// Dados de exemplo dos testes do PDF. Não é um arquivo de teste.
export const hoje = new Date("2026-12-30T15:00:00Z");

export const oficinaVazia: OficinaDocumento = {
  nome: "Oficina", telefone: null, cnpj: null, cidade: null, uf: null, cep: null,
  logradouro: null, numero: null, bairro: null, garantiaDias: null,
  garantiaTexto: null, orcamentoValidadeDias: null,
};

export const oficina: OficinaDocumento = {
  nome: "Oficina Exemplo", telefone: "17936189694", cnpj: "12345678000190",
  cidade: "Rio Preto", uf: "SP", cep: "15010000", logradouro: "Rua das Oficinas",
  numero: "100", bairro: "Centro", garantiaDias: 90,
  garantiaTexto: "Não cobre mau uso.", orcamentoValidadeDias: 7,
};

export const peca: ItemDocumento = {
  descricao: "Pastilha de freio dianteira", quantidade: 2, precoCentavos: 15000, tipo: "produto", codigo: "ONX-12",
};
export const servico: ItemDocumento = {
  descricao: "Alinhamento e balanceamento", quantidade: 1, precoCentavos: 20000, tipo: "servico", codigo: null,
};

export const os: OSDocumento = {
  id: "os-1", numero: 42, status: "entregue", criadoEm: "2026-12-10T13:00:00Z",
  entregueEm: "2026-12-12T20:00:00Z", forma: "credito", parcelas: 2,
  placa: "ABC1D23", marca: "Honda", modelo: "CG 160", ano: 2015, km: 45000,
  cliente: { nome: "João", documento: "12345678900", telefone: "17999998888" },
  itens: [servico, peca], totalCentavos: 50000,
  relato: null, observacoes: null,
};
