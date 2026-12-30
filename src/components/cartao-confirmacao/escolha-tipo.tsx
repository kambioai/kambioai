import type { TipoItem } from "@/types";

const OPCOES: { tipo: TipoItem; rotulo: string }[] = [
  { tipo: "produto", rotulo: "Peça" },
  { tipo: "servico", rotulo: "Serviço" },
];

/**
 * Peça ou Serviço de um item fora do catálogo (PLAN-11). Separa os blocos do PDF
 * e, na nota, decide se o item é mercadoria ou mão de obra.
 */
export function EscolhaTipo({
  valor,
  descricao,
  desabilitado = false,
  onEscolher,
}: {
  valor: TipoItem | null;
  /** Nome do item, pro rótulo de acessibilidade. */
  descricao: string;
  desabilitado?: boolean;
  onEscolher: (tipo: TipoItem) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`${descricao}: peça ou serviço`}
      className="flex items-center gap-2"
    >
      {valor === null ? (
        <span className="min-w-0 flex-1 text-legenda text-atencao">
          É peça ou serviço?
        </span>
      ) : null}
      {OPCOES.map((op) => (
        <button
          key={op.tipo}
          type="button"
          aria-pressed={valor === op.tipo}
          disabled={desabilitado}
          onClick={() => onEscolher(op.tipo)}
          className={`h-12 rounded-xl border px-4 text-legenda font-medium outline-none focus-visible:ring-2 focus-visible:ring-principal disabled:opacity-60 ${
            valor === op.tipo
              ? "border-principal bg-principal text-white"
              : "border-linha bg-superficie text-principal hover:bg-fundo"
          }`}
        >
          {op.rotulo}
        </button>
      ))}
    </div>
  );
}
