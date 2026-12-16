// Gera os PNGs do PWA a partir de public/icons/icon.svg usando sharp.
// Uso: npm run gerar-icones
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const aqui = dirname(fileURLToPath(import.meta.url));
const pastaIcones = join(aqui, "..", "public", "icons");
const svg = await readFile(join(pastaIcones, "icon.svg"));

// Badge do push (Android): silhueta do "K" em branco, fundo transparente. O
// Android usa só o alpha e pinta de branco na barra de status — se usarmos a
// logo colorida (opaca), ele vira um quadrado branco. 96px é o tamanho sugerido.
const badgeSvg = await readFile(join(pastaIcones, "badge.svg"));
await sharp(badgeSvg)
  .resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(join(pastaIcones, "badge-96.png"));
console.log("gerado: badge-96.png");

/** @type {{nome: string, tamanho: number, maskable?: boolean, fundo?: boolean}[]} */
const alvos = [
  { nome: "icon-192.png", tamanho: 192 },
  { nome: "icon-512.png", tamanho: 512 },
  { nome: "icon-maskable-512.png", tamanho: 512, maskable: true },
  // apple-touch (iOS): quadrado CHEIO, sem transparência. O iOS preenche o alpha
  // com preto e arredonda sozinho — então os cantos precisam ser marinho sólido,
  // senão o ícone do app e as notificações do PWA ficam com moldura preta.
  { nome: "apple-touch-icon.png", tamanho: 180, fundo: true },
];

for (const alvo of alvos) {
  // apple-touch: compõe a logo sobre fundo marinho SÓLIDO (sem cantos
  // transparentes), que o iOS exige.
  if (alvo.fundo) {
    const miolo = await sharp(svg)
      .resize(alvo.tamanho, alvo.tamanho)
      .png()
      .toBuffer();
    await sharp({
      create: {
        width: alvo.tamanho,
        height: alvo.tamanho,
        channels: 4,
        background: "#0F2A4A",
      },
    })
      .composite([{ input: miolo }])
      .png()
      .toFile(join(pastaIcones, alvo.nome));
    console.log("gerado:", alvo.nome);
    continue;
  }
  // Maskable: margem de segurança (~10%) com fundo marinho para não cortar o "K".
  if (alvo.maskable) {
    const interno = Math.round(alvo.tamanho * 0.8);
    const margem = Math.round((alvo.tamanho - interno) / 2);
    const miolo = await sharp(svg).resize(interno, interno).png().toBuffer();
    await sharp({
      create: {
        width: alvo.tamanho,
        height: alvo.tamanho,
        channels: 4,
        background: "#0F2A4A",
      },
    })
      .composite([{ input: miolo, top: margem, left: margem }])
      .png()
      .toFile(join(pastaIcones, alvo.nome));
  } else {
    await sharp(svg)
      .resize(alvo.tamanho, alvo.tamanho)
      .png()
      .toFile(join(pastaIcones, alvo.nome));
  }
  console.log("gerado:", alvo.nome);
}
