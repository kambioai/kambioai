import { Megaphone } from "lucide-react";

import { FormComunicado } from "@/components/admin/form-comunicado";
import { ListaComunicados } from "@/components/admin/lista-comunicados";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { listarComunicados } from "@/lib/dados/admin";
import { SEGMENTOS, rotuloSegmento } from "@/lib/rotulos";

export default async function ComunicadosAdmin() {
  const comunicados = await listarComunicados();
  const segmentos = SEGMENTOS.map((s) => ({ valor: s, rotulo: rotuloSegmento[s] }));

  return (
    <section className="space-y-5">
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Comunicados
      </h1>

      <FormComunicado segmentos={segmentos} />

      {comunicados.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum comunicado"
          mensagem="Crie um aviso para enviar às oficinas."
          icone={Megaphone}
        />
      ) : (
        <ListaComunicados comunicados={comunicados} segmentos={segmentos} />
      )}
    </section>
  );
}
