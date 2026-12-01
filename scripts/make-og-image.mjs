// Builds public/og.png, the 1200×630 image shown when the site link is
// shared (iMessage, Discord, Slack, social). Run: node scripts/make-og-image.mjs
// Original artwork only (no campus photos), so it needs no attribution.
import sharp from "sharp";

const W = 1200;
const H = 630;
const gold = "#f4c64f";
const red = "#ee3835";
const ink = "#131413";
const paper = "#f7f5ee";
const muted = "#a5a79e";
const font = "'DM Sans', 'Segoe UI', Arial, sans-serif";

const logo = (x, y, s) => `
  <g transform="translate(${x} ${y}) scale(${s})">
    <path d="M7 37a19 19 0 0 1 38 0H7m6 0v9m26-9v9" stroke="${gold}" stroke-width="5" stroke-linecap="round" fill="${gold}"/>
    <circle cx="49" cy="31" r="6" fill="${gold}"/>
    <path d="M31 1a9 9 0 0 0-9 9c0 7 9 15 9 15s9-8 9-15a9 9 0 0 0-9-9" fill="${red}"/>
    <circle cx="31" cy="10" r="3" fill="${ink}"/>
  </g>`;

const pin = `<path d="M0-34a22 22 0 0 0-22 22c0 17 22 38 22 38s22-21 22-38a22 22 0 0 0-22-22z" fill="${red}"/><circle cy="-12" r="8" fill="${ink}"/>`;
const glass = `<circle cx="-6" cy="-8" r="18" fill="none" stroke="${gold}" stroke-width="7"/><path d="M7 5l16 16" stroke="${gold}" stroke-width="9" stroke-linecap="round"/>`;
const turtle = `<g transform="translate(-30 -26) scale(1.15)">
    <path d="M7 37a19 19 0 0 1 38 0H7m6 0v9m26-9v9" stroke="${gold}" stroke-width="5" stroke-linecap="round" fill="${gold}"/>
    <circle cx="49" cy="31" r="6" fill="${gold}"/><circle cx="51" cy="29" r="1.6" fill="${ink}"/>
    <path d="M14 30c4-6 9-9 12-9s8 3 12 9" stroke="${ink}" stroke-width="2" fill="none" opacity=".45"/>
  </g>`;

const card = (y, icon, title, line) => `
  <g transform="translate(712 ${y})">
    <rect width="420" height="132" rx="20" fill="#1d1e1b" stroke="#353731" stroke-width="2"/>
    <rect x="22" y="22" width="88" height="88" rx="18" fill="${ink}" stroke="#353731" stroke-width="2"/>
    <g transform="translate(66 70)">${icon}</g>
    <text x="130" y="60" font-family="${font}" font-size="31" font-weight="800" fill="${paper}">${title}</text>
    <text x="130" y="96" font-family="${font}" font-size="22" font-weight="500" fill="${muted}">${line}</text>
  </g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="0.18" cy="0.1" r="0.9">
      <stop offset="0" stop-color="#3a1715"/>
      <stop offset="0.55" stop-color="${ink}"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect x="0" y="0" width="${W}" height="10" fill="${red}"/>
  <rect x="0" y="10" width="${W}" height="6" fill="${gold}"/>
  ${logo(72, 78, 1.9)}
  <text x="208" y="146" font-family="${font}" font-size="52" font-weight="800" fill="${paper}">terpguessr<tspan fill="${red}">.</tspan></text>
  <text x="72" y="300" font-family="${font}" font-size="66" font-weight="900" fill="${paper}">Three campus</text>
  <text x="72" y="386" font-family="${font}" font-size="66" font-weight="900" fill="${gold}">games for Terps.</text>
  <text x="74" y="458" font-family="${font}" font-size="28" font-weight="500" fill="${muted}">Daily challenges, shared leaderboards,</text>
  <text x="74" y="496" font-family="${font}" font-size="28" font-weight="500" fill="${muted}">and one very lucky turtle nose.</text>
  <text x="74" y="574" font-family="${font}" font-size="24" font-weight="700" fill="${paper}" letter-spacing="1">UNIVERSITY OF MARYLAND · COLLEGE PARK</text>
  ${card(92, pin, "TerpGuessr", "Pin the photo on the map")}
  ${card(244, glass, "Campus Detective", "Name the place in 5 clues")}
  ${card(396, turtle, "Testudo Clicker", "Rub the nose. Graduate.")}
  <text x="1130" y="590" text-anchor="end" font-family="${font}" font-size="20" font-weight="500" fill="#6f7169">Independent student project</text>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile("public/og.png");
console.log("Wrote public/og.png");

// Home-screen icon for iOS (apple-touch-icon), from the favicon artwork.
await sharp("public/favicon.svg", { density: 600 })
  .resize(180, 180)
  .flatten({ background: ink })
  .png()
  .toFile("public/og-icon.png");
console.log("Wrote public/og-icon.png");
