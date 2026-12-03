"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";

import type { PontoLucro } from "@/lib/dados";
import { formatarReais } from "@/lib/utils";

/** Gráfico de lucro por dia (últimos 7 dias) — Recharts. */
export function GraficoLucro({ dados }: { dados: PontoLucro[] }) {
  const data = dados.map((d) => ({
    eixo: d.eixo,
    rotulo: d.rotulo,
    lucro: d.lucroCentavos / 100,
  }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
          <CartesianGrid vertical={false} stroke="#E2E6EC" />
          <XAxis
            dataKey="eixo"
            tickLine={false}
            axisLine={false}
            interval={0}
            height={38}
            tick={<TickEixo />}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fontSize: 12, fill: "#556070" }}
            tickFormatter={(v: number) => `R$${v}`}
          />
          <Tooltip cursor={{ fill: "#F3F5F8" }} content={<DicaLucro />} />
          <Bar dataKey="lucro" fill="#E8590C" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Tick do eixo X em duas linhas: dia do mês em cima, dia da semana embaixo
 *  (ou uma linha só pra "Hoje"/"Ontem"). */
function TickEixo(props: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  const { x = 0, y = 0, payload } = props;
  const linhas = String(payload?.value ?? "").split("\n");
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} dy={13} textAnchor="middle" fontSize={11} fill="#556070">
        {linhas[0]}
      </text>
      {linhas[1] ? (
        <text x={0} dy={27} textAnchor="middle" fontSize={10} fill="#8A93A0">
          {linhas[1]}
        </text>
      ) : null}
    </g>
  );
}

function DicaLucro({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const ponto = payload[0];
  const rotulo =
    (ponto?.payload as { rotulo?: string } | undefined)?.rotulo ?? "";
  const valor = ponto?.value ?? 0;
  return (
    <div className="rounded-lg border border-linha bg-superficie px-3 py-2 text-legenda shadow-md">
      <p className="text-texto-secundario">{rotulo}</p>
      <p className="font-medium text-texto">
        {formatarReais(Math.round(valor * 100))}
      </p>
    </div>
  );
}
