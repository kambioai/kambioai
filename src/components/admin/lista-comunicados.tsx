"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Send, Trash2 } from "lucide-react";

import type { PublicoComunicado } from "@/lib/admin/comunicado";
import type { Comunicado } from "@/lib/mock/admin";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  editarComunicado,
  excluirComunicado,
  reenviarComunicado,
} from "@/server/admin";

const INPUT =
  "w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

function diasLabel(dias: number): string {
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** Lista de comunicados do admin com editar / excluir / reenviar (PLAN-7 F8). */
export function ListaComunicados({
  comunicados,
  segmentos,
}: {
  comunicados: Comunicado[];
  segmentos: { valor: string; rotulo: string }[];
}) {
  const router = useRouter();
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmarId, setConfirmarId] = useState<string | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Campos do editor (carregados ao abrir "Editar").
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [publico, setPublico] = useState<PublicoComunicado>("todas");

  function abrirEdicao(c: Comunicado) {
    setErro(null);
    setMsg(null);
    setConfirmarId(null);
    setEditandoId(c.id);
    setTitulo(c.titulo);
    setCorpo(c.corpo);
    setPublico(c.publicoRaw as PublicoComunicado);
  }

  async function salvarEdicao(id: string) {
    setOcupadoId(id);
    setErro(null);
    const r = await editarComunicado({ id, titulo, corpo, publico });
    setOcupadoId(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setEditandoId(null);
    setMsg("Comunicado atualizado.");
    router.refresh();
  }

  async function excluir(id: string) {
    setOcupadoId(id);
    setErro(null);
    const r = await excluirComunicado(id);
    setOcupadoId(null);
    setConfirmarId(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setMsg("Comunicado excluído.");
    router.refresh();
  }

  async function reenviar(id: string) {
    setOcupadoId(id);
    setErro(null);
    setMsg(null);
    const r = await reenviarComunicado(id);
    setOcupadoId(null);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setMsg(
      r.alcance > 0
        ? `Reenviado — ${r.alcance} ${r.alcance === 1 ? "aparelho avisado" : "aparelhos avisados"}.`
        : "Reenviado. Nenhum patrão com avisos ligados ainda.",
    );
    router.refresh();
  }

  if (comunicados.length === 0) return null;

  return (
    <div className="space-y-2">
      {erro ? (
        <p className="rounded-lg bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}
      {msg ? (
        <p className="rounded-lg bg-confirmado/10 px-3 py-2 text-legenda text-confirmado">
          {msg}
        </p>
      ) : null}

      <ul className="space-y-2">
        {comunicados.map((c) => {
          const ocupado = ocupadoId === c.id;
          if (editandoId === c.id) {
            return (
              <li
                key={c.id}
                className="space-y-3 rounded-xl border border-linha bg-superficie p-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor={`ed-titulo-${c.id}`}
                    className="block text-legenda font-medium text-texto"
                  >
                    Título
                  </label>
                  <input
                    id={`ed-titulo-${c.id}`}
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    className={cn(INPUT, "h-12")}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`ed-corpo-${c.id}`}
                    className="block text-legenda font-medium text-texto"
                  >
                    Mensagem
                  </label>
                  <textarea
                    id={`ed-corpo-${c.id}`}
                    value={corpo}
                    onChange={(e) => setCorpo(e.target.value)}
                    rows={3}
                    className={cn(INPUT, "p-3")}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`ed-publico-${c.id}`}
                    className="block text-legenda font-medium text-texto"
                  >
                    Para quem
                  </label>
                  <select
                    id={`ed-publico-${c.id}`}
                    value={publico}
                    onChange={(e) => setPublico(e.target.value as PublicoComunicado)}
                    className={cn(INPUT, "h-12")}
                  >
                    <option value="todas">Todas as oficinas</option>
                    <option value="basico">Plano Básico</option>
                    <option value="pro">Plano PRO</option>
                    <optgroup label="Por segmento">
                      {segmentos.map((s) => (
                        <option key={s.valor} value={s.valor}>
                          {s.rotulo}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => salvarEdicao(c.id)}
                    disabled={
                      ocupado ||
                      titulo.trim().length < 3 ||
                      corpo.trim().length < 3
                    }
                  >
                    {ocupado ? "Salvando..." : "Salvar"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secundario"
                    className="flex-1"
                    onClick={() => setEditandoId(null)}
                    disabled={ocupado}
                  >
                    Cancelar
                  </Button>
                </div>
              </li>
            );
          }

          return (
            <li
              key={c.id}
              className="rounded-xl border border-linha bg-superficie p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-texto">{c.titulo}</p>
                  <p className="text-legenda text-texto-secundario">
                    Para: {c.publico}
                    {c.status === "enviado"
                      ? ` · ${c.alcance} ${c.alcance === 1 ? "aparelho avisado" : "aparelhos avisados"} · enviado ${diasLabel(c.diasAtras)}`
                      : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1 text-legenda font-medium",
                    c.status === "enviado"
                      ? "bg-confirmado/10 text-confirmado"
                      : "bg-fundo text-texto-secundario",
                  )}
                >
                  {c.status === "enviado" ? "Enviado" : "Rascunho"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secundario"
                  onClick={() => abrirEdicao(c)}
                  disabled={ocupado}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Editar
                </Button>
                <Button
                  size="sm"
                  variant="secundario"
                  onClick={() => reenviar(c.id)}
                  disabled={ocupado}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {ocupado ? "Reenviando..." : "Reenviar"}
                </Button>
                {confirmarId === c.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="secundario"
                      className="text-erro"
                      onClick={() => excluir(c.id)}
                      disabled={ocupado}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {ocupado ? "Excluindo..." : "Confirmar exclusão"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secundario"
                      onClick={() => setConfirmarId(null)}
                      disabled={ocupado}
                    >
                      Cancelar
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="secundario"
                    className="text-erro"
                    onClick={() => {
                      setConfirmarId(c.id);
                      setErro(null);
                      setMsg(null);
                    }}
                    disabled={ocupado}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Excluir
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
