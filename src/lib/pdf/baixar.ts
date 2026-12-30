/**
 * Pede o PDF ao servidor e baixa no aparelho, com o nome que o servidor deu
 * (ex.: "os-0042.pdf"). Só no navegador. Devolve false se não conseguiu.
 */
export async function baixarPdf(corpo: unknown): Promise<boolean> {
  try {
    const res = await fetch("/api/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    if (!res.ok) return false;
    const nome = /filename="([^"]+)"/.exec(
      res.headers.get("Content-Disposition") ?? "",
    )?.[1];
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = nome ?? "comprovante.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}
