// Rebuild the platform's social preview from its original artwork and config.
// Node 24+ supports the erased TypeScript-only config import.
import sharp from "sharp";
import { PLATFORM, GAMES } from "../src/platform/config.ts";
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const text = (x, y, value, size = 30, color = "#f7f5ee", weight = 700) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" font-family="DM Sans,Arial,sans-serif">${escape(value)}</text>`;
const base = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#131413"/><path d="M45 35H1155" stroke="#ee3835" stroke-width="6"/>${text(118, 99, PLATFORM.wordmark + ".", 35, "#f4c64f", 800)}${text(45, 175, "Your campus. Your arcade.", 57, "#f7f5ee", 850)}${text(45, 222, PLATFORM.description, 26, "#c3cbb7", 500)}${GAMES.map((g, i) => text(57 + i * 375, 493, g.name, 29)).join("")}${text(45, 576, PLATFORM.url.replace("https://", ""), 25, "#f4c64f")}${text(45, 609, PLATFORM.independence, 17, "#aeb79f", 400)}</svg>`,
);
const overlays = [
  {
    input: await sharp("public/arcade/logo.png")
      .resize(56, 63, { fit: "contain" })
      .toBuffer(),
    left: 48,
    top: 49,
  },
];
for (let i = 0; i < 3; i++) {
  const image = await sharp("public/arcade/games.webp")
    .extract({ left: i * 600, top: 0, width: 600, height: 600 })
    .resize(360, 210, { fit: "cover" })
    .png()
    .toBuffer();
  overlays.push({ input: image, left: 45 + i * 375, top: 254 });
}
await sharp(base).composite(overlays).png().toFile("public/og.png");
await sharp("public/arcade/logo.png")
  .resize(180, 180, { fit: "contain" })
  .flatten({ background: "#131413" })
  .png()
  .toFile("public/og-icon.png");
console.log("Updated Terp Arcade social preview and home-screen icon.");
