import { PLATFORM } from "./config";
import { track } from "./analytics";
export interface ResultCard {
  title: string;
  subtitle: string;
  score: string;
  lines: string[];
  url?: string;
}
export const CARD_SIZES = {
  story: [1080, 1920],
  square: [1080, 1080],
  landscape: [1200, 630],
} as const;
export type CardFormat = keyof typeof CARD_SIZES;
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else line = next;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineHeight;
}
export async function makeResultImage(card: ResultCard, format: CardFormat) {
  const [w, h] = CARD_SIZES[format];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image creation is unavailable in this browser.");
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    /* system fallback */
  }
  ctx.fillStyle = "#131413";
  ctx.fillRect(0, 0, w, h);
  const pad = format === "landscape" ? 60 : 70;
  const landscape = format === "landscape",
    story = format === "story";
  const width = w - 2 * pad;
  ctx.fillStyle = "#ee3835";
  ctx.fillRect(pad, landscape ? 32 : story ? 75 : 65, width, landscape ? 5 : 8);
  ctx.fillStyle = "#f4c64f";
  ctx.font = `800 ${landscape ? 28 : story ? 42 : 36}px "DM Sans", sans-serif`;
  ctx.fillText(
    PLATFORM.name.toLowerCase() + ".",
    pad,
    landscape ? 89 : story ? 160 : 140,
  );
  ctx.fillStyle = "#f7f5ee";
  ctx.font = `800 ${landscape ? 46 : story ? 76 : 58}px "DM Sans", sans-serif`;
  let y = wrap(
    ctx,
    card.title,
    pad,
    landscape ? 161 : story ? 390 : 245,
    width,
    landscape ? 54 : story ? 88 : 68,
  );
  ctx.fillStyle = "#b7bdab";
  ctx.font = `${landscape ? 22 : story ? 35 : 28}px "DM Sans", sans-serif`;
  y = wrap(
    ctx,
    card.subtitle,
    pad,
    y + (landscape ? 4 : 15),
    width,
    landscape ? 29 : story ? 45 : 37,
  );
  ctx.fillStyle = "#f4c64f";
  let scoreSize = landscape ? 68 : story ? 120 : 100;
  ctx.font = `800 ${scoreSize}px "DM Sans", sans-serif`;
  while (ctx.measureText(card.score).width > width && scoreSize > 32) {
    scoreSize -= 2;
    ctx.font = `800 ${scoreSize}px "DM Sans", sans-serif`;
  }
  y = wrap(
    ctx,
    card.score,
    pad,
    y + (landscape ? 45 : story ? 150 : 80),
    width,
    landscape ? 83 : story ? 140 : 110,
  );
  ctx.fillStyle = "#f7f5ee";
  ctx.font = `${landscape ? 23 : story ? 39 : 30}px "DM Sans", sans-serif`;
  for (const line of card.lines.slice(0, landscape ? 3 : 6)) {
    const lineHeight = landscape ? 31 : story ? 58 : 44;
    if (y + lineHeight > h - (landscape ? 105 : 160)) break;
    y = wrap(
      ctx,
      line,
      pad,
      y + (landscape ? 2 : story ? 22 : 15),
      width,
      lineHeight,
    );
  }
  if (!landscape) {
    const artY = y + (story ? 50 : 25);
    const artHeight = Math.min(story ? 530 : 205, h - 175 - artY);
    if (artHeight > 80) {
      try {
        const atlas = new Image();
        atlas.src = "/arcade/games.webp";
        await Promise.race([
          atlas.decode(),
          new Promise((_, reject) =>
            setTimeout(() => reject(Error("Artwork unavailable")), 1500),
          ),
        ]);
        const game = /TerpGuessr/.test(card.title)
          ? 0
          : /Detective/.test(card.title)
            ? 1
            : /Testudo|Clicker/.test(card.title)
              ? 2
              : -1;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pad, artY, width, artHeight, 10);
        ctx.clip();
        if (game === -1) ctx.drawImage(atlas, pad, artY, width, artHeight);
        else {
          const sourceHeight = Math.min(600, (600 * artHeight) / width);
          ctx.drawImage(
            atlas,
            game * 600,
            (600 - sourceHeight) / 2,
            600,
            sourceHeight,
            pad,
            artY,
            width,
            artHeight,
          );
        }
        ctx.restore();
      } catch {
        /* Results stay downloadable when artwork cannot load. */
      }
    }
  }
  ctx.fillStyle = "#747a6b";
  ctx.fillRect(pad, h - (landscape ? 115 : 135), width, 1);
  ctx.fillStyle = "#f7f5ee";
  ctx.font = '26px "DM Sans", sans-serif';
  ctx.fillText(
    (card.url || PLATFORM.url).replace(/^https?:\/\//, ""),
    pad,
    h - 78,
  );
  ctx.fillStyle = "#9fa592";
  ctx.font = '18px "DM Sans", sans-serif';
  ctx.fillText("Independent student project · UMD", pad, h - 43);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Image export failed."))),
      "image/png",
    ),
  );
}
export async function downloadResultImage(
  card: ResultCard,
  format: CardFormat,
) {
  const blob = await makeResultImage(card, format);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `terp-arcade-${format}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  track("share_image_generated", { format });
  return blob;
}
