import { NextResponse } from "next/server";

import { membroAtual } from "@/lib/permissoes";
import { criarClienteServico } from "@/lib/supabase/service";

// POST /api/logo — sobe a logo da oficina (PNG) no Storage; DELETE — remove.
// A escrita usa service role (bypassa a RLS do Storage) atrás da checagem de
// membro — por isso o bucket `logos` não precisa de policies de objeto.
export const runtime = "nodejs";

const MAX_BYTES = 2_000_000; // 2 MB

export async function POST(req: Request) {
  const membro = await membroAtual();
  if (!membro) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }
  // Só o patrão mexe na logo (CLAUDE.md §11): o funcionário nem vê o botão, mas
  // a rota também barra — a tela nunca é a única barreira.
  if (membro.papel !== "patrao") {
    return NextResponse.json(
      { erro: "Só o dono pode alterar a logo." },
      { status: 403 },
    );
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("logo");
  if (!(file instanceof File)) {
    return NextResponse.json({ erro: "Envie um arquivo." }, { status: 400 });
  }
  if (file.type !== "image/png") {
    return NextResponse.json(
      { erro: "A logo precisa ser um PNG." },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { erro: "Imagem muito grande (máximo 2 MB)." },
      { status: 400 },
    );
  }

  const svc = criarClienteServico();
  // Caminho novo a cada upload (evita CDN servir a logo antiga).
  const path = `${membro.empresaId}/logo-${Date.now()}.png`;

  // Apaga a logo anterior, se houver.
  const { data: emp } = await svc
    .from("empresas")
    .select("logo_path")
    .eq("id", membro.empresaId)
    .maybeSingle();
  if (emp?.logo_path) {
    await svc.storage.from("logos").remove([emp.logo_path]);
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const { error } = await svc.storage
    .from("logos")
    .upload(path, buf, { contentType: "image/png", upsert: true });
  if (error) {
    return NextResponse.json(
      { erro: "Não consegui salvar a logo. Tente de novo." },
      { status: 500 },
    );
  }

  await svc.from("empresas").update({ logo_path: path }).eq("id", membro.empresaId);

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const url = `${base}/storage/v1/object/public/logos/${path}`;
  return NextResponse.json({ ok: true, url });
}

export async function DELETE() {
  const membro = await membroAtual();
  if (!membro) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }
  if (membro.papel !== "patrao") {
    return NextResponse.json(
      { erro: "Só o dono pode alterar a logo." },
      { status: 403 },
    );
  }

  const svc = criarClienteServico();
  const { data: emp } = await svc
    .from("empresas")
    .select("logo_path")
    .eq("id", membro.empresaId)
    .maybeSingle();
  if (emp?.logo_path) {
    await svc.storage.from("logos").remove([emp.logo_path]);
  }
  await svc.from("empresas").update({ logo_path: null }).eq("id", membro.empresaId);

  return NextResponse.json({ ok: true });
}
