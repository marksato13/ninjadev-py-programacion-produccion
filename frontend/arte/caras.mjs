/* Caras de las señales, en PNG, para pegarlas en los modelos de `renders.py`.
   node arte/caras.mjs <carpeta de salida> <carpeta con Overpass.ttf> <carpeta assets/fill de @phosphor-icons/core>
   Los pictogramas son de Phosphor (MIT) y la letra es Overpass (OFL). Los destinos y las calles son inventados. */
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { chromium } from "@playwright/test";

const [out, fonts, icons] = process.argv.slice(2).map((p) => resolve(p));
mkdirSync(out, { recursive: true });

const B = "#0b53a6", A = "#ffb300", R = "#c1121f", K = "#14181d", W = "#f8f9f6", G = "#08734a", O = "#f4701f";
const pic = (name, x, y, size, fill) => {
  const body = readFileSync(join(icons, `${name}-fill.svg`), "utf8").replace(/^[\s\S]*?<svg[^>]*>/, "").replace("</svg>", "");
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 256 256" fill="${fill}">${body}</svg>`;
};
const text = (s, x, y, size, fill = W, anchor = "start", weight = 700) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${s}</text>`;
const rect = (w, h, bg, line, inset = 22, r = 50, sw = 14) => `<path d="M0 0h${w}v${h}H0z" fill="${bg}"/><rect x="${inset}" y="${inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="${r}" fill="none" stroke="${line}" stroke-width="${sw}"/>`;
const rhomb = (bg, line, inner) => `<path d="M0 0h1000v1000H0z" fill="${bg}"/><path d="M500 52 948 500 500 948 52 500z" fill="none" stroke="${line}" stroke-width="20" stroke-linejoin="round"/>${inner}`;
const arrow = (x, y, size, turn, fill = W) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size / 100})"><path d="M0-50 42-4 42 22 11-10V50H-11V-10L-42 22V-4z" fill="${fill}"/></g>`;
const stripes = (w, h, a, b, step = 150, lean = 1) => {
  let d = "";
  for (let x = -h * 2; x < w + h * 2; x += step * 2) d += `M${x} ${h}l${h * lean}-${h}h${step}l${-h * lean} ${h}z`;
  return `<path d="M0 0h${w}v${h}H0z" fill="${a}"/><path d="${d}" fill="${b}"/>`;
};
const winding = `<path d="M420 790V650c0-120 190-110 190-250v-60" fill="none" stroke="${K}" stroke-width="84"/><path d="M610 180 738 364H482z" fill="${K}"/>`;

const FACES = {
  pare: [1000, 1000, `<path d="M0 0h1000v1000H0z" fill="${R}"/><path d="M308 36h384l272 272v384L692 964H308L36 692V308z" fill="none" stroke="${W}" stroke-width="26"/>${text("PARE", 500, 612, 318, W, "middle", 800)}`],
  velocidad: [1000, 1000, `<path d="M0 0h1000v1000H0z" fill="${W}"/><circle cx="500" cy="500" r="425" fill="none" stroke="${R}" stroke-width="104"/>${text("60", 500, 655, 430, K, "middle", 800)}`],
  curva: [1000, 1000, rhomb(A, K, winding)],
  chevron: [700, 900, `<path d="M0 0h700v900H0z" fill="${A}"/><path d="M150 90h190l240 360-240 360H150l240-360z" fill="${K}"/>`],
  destino: [1700, 1000, rect(1700, 1000, B, W) + arrow(200, 285, 200, 0) + text("Puerto Norte", 340, 345, 168) + text("12", 1600, 345, 168, W, "end") + `<path d="M90 500H1610" stroke="${W}" stroke-width="10"/>` + arrow(200, 740, 200, 90) + text("Valle Alto", 340, 799, 168) + text("34", 1600, 799, 168, W, "end")],
  portico1: [1500, 1000, rect(1500, 1000, B, W) + text("Centro", 750, 330, 230, W, "middle") + text("Av. del Puerto", 750, 560, 170, W, "middle", 600) + arrow(750, 790, 250, 180)],
  portico2: [1500, 1000, rect(1500, 1000, B, W) + `<rect x="120" y="120" width="420" height="170" rx="30" fill="${A}"/>${text("Salida 7", 330, 245, 110, K, "middle", 800)}` + text("Valle Alto", 120, 540, 210) + arrow(1290, 720, 300, 45) + text("1 km", 120, 800, 170, W, "start", 600)],
  calle1: [1800, 380, rect(1800, 380, B, W, 16, 30, 10) + text("Jr. Los Sauces", 90, 250, 186) + text("400", 1715, 250, 104, W, "end", 600)],
  calle2: [1800, 380, rect(1800, 380, B, W, 16, 30, 10) + text("Av. del Puerto", 90, 250, 186) + text("1200", 1715, 250, 104, W, "end", 600)],
  obra: [1000, 1000, rhomb(O, K, pic("shovel", 250, 250, 500, K))],
  franjas: [1800, 240, stripes(1800, 240, W, O)],
  franjasnegras: [900, 1200, stripes(900, 1200, A, K, 170, 0.8)],
  carril: [1600, 1200, `<path d="M70 0h60v1200H70zM1470 0h60v1200h-60z" fill="${W}"/><path d="M800 120 1030 500H860v580H740V500H570z" fill="${W}"/>`],
  bici: [1600, 1200, `<path d="M0 0h1600v1200H0z" fill="${B}" opacity=".94"/><path d="M50 0h50v1200H50zM1500 0h50v1200h-50z" fill="${W}"/>${pic("bicycle", 430, 380, 740, W)}<path d="M800 90 1010 290 930 290 800 190 670 290 590 290z" fill="${W}"/>`],
  plazas: [1600, 1200, `<path d="M60 0h46v900H60zM777 0h46v900h-46zM1494 0h46v900h-46z" fill="${W}"/>${text("14", 440, 560, 380, W, "middle", 800)}<path d="M870 60h580v640H870z" fill="${B}"/>${pic("wheelchair", 900, 120, 520, W)}<path d="M1380 1040H300v50L170 1010l130-80v50h1080z" fill="${W}"/>`],
  cebra: [1600, 1200, `${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${90 + i * 250} 260h150v760H${90 + i * 250}z" fill="${W}"/>`).join("")}<path d="M60 90h1480v60H60z" fill="${W}"/>`],
  salida: [1700, 760, `<path d="M0 0h1700v760H0z" fill="#d9f2c4"/><path d="M36 36h1628v688H36z" fill="${G}"/>${pic("person-simple-run", 60, 90, 560, "#e2f7d0")}${text("SALIDA", 1130, 420, 250, "#e2f7d0", "middle", 800)}<path d="M760 560h620v-70l170 110-170 110v-70H760z" fill="#e2f7d0" transform="translate(0 -20)"/>`],
  luminosa: [1700, 760, `<path d="M0 0h1700v760H0z" fill="#fffdf6"/>${text("SALIDA", 1010, 480, 330, R, "middle", 800)}<path d="M70 320h170V230l150 150-150 150v-90H70z" fill="${R}"/>`],
  prohibido: [900, 1100, `<path d="M0 0h900v1100H0z" fill="${W}"/>${pic("cigarette", 210, 200, 480, K)}<circle cx="450" cy="440" r="320" fill="none" stroke="${R}" stroke-width="74"/><path d="M225 215 675 665" stroke="${R}" stroke-width="74"/>${text("No fumar", 450, 960, 150, K, "middle", 800)}`],
  riesgo: [900, 1100, `<path d="M0 0h900v1100H0z" fill="${W}"/><path d="M450 90 830 740H70z" fill="${A}" stroke="${K}" stroke-width="36" stroke-linejoin="round"/>${pic("lightning", 270, 310, 360, K)}${text("Riesgo", 450, 905, 130, K, "middle", 800)}${text("eléctrico", 450, 1035, 130, K, "middle", 800)}`],
  casco: [900, 1100, `<path d="M0 0h900v1100H0z" fill="${W}"/><circle cx="450" cy="440" r="350" fill="${B}"/>${pic("hard-hat", 190, 175, 520, W)}${text("Use casco", 450, 960, 150, K, "middle", 800)}`],
  extintor: [900, 1100, `<path d="M0 0h900v1100H0z" fill="${R}"/>${pic("fire-extinguisher", 130, 90, 640, W)}${text("Extintor", 450, 960, 170, W, "middle", 800)}`],
  mina: [1700, 1150, rect(1700, 1150, A, K, 26, 40, 18) + pic("truck", 540, 40, 620, K) + text("Ceda el paso al", 850, 790, 170, K, "middle", 800) + text("equipo pesado", 850, 980, 170, K, "middle", 800)],
  agua: [1500, 420, `<path d="M0 0h1500v420H0z" fill="${B}"/>${pic("drop", 60, 60, 300, W)}${text("Agua", 420, 290, 230)}<path d="M1010 170h260v-70l170 110-170 110v-70h-260z" fill="${W}"/>`],
  gas: [1500, 420, `<path d="M0 0h1500v420H0z" fill="${A}"/>${pic("fire", 60, 60, 300, K)}${text("Gas", 420, 290, 230, K)}<path d="M1440 170h-260v-70L1010 210l170 110v-70h260z" fill="${K}"/>`],
  residuos: [1000, 1000, `<path d="M0 0h1000v1000H0z" fill="${W}"/><path d="M0 500h1000v500H0z" fill="${K}"/><path d="M500 52 948 500 500 948 52 500z" fill="none" stroke="${K}" stroke-width="16"/><path d="M500 948 948 500H52z" fill="${K}"/><path d="M70 500 500 930 930 500" fill="none" stroke="${W}" stroke-width="14"/>${pic("flask", 320, 130, 360, K)}${text("8", 500, 840, 230, W, "middle", 800)}`],
  nivel: [2000, 680, rect(2000, 680, B, W, 22, 40, 12) + `<rect x="90" y="110" width="460" height="460" rx="60" fill="${W}"/>${text("P", 320, 500, 440, B, "middle", 800)}` + text("Nivel 2", 660, 340, 230) + text("Plazas 201 a 260", 660, 520, 120, W, "start", 600) + arrow(1780, 340, 330, 90)],
  flecha: [1000, 1000, rect(1000, 1000, B, W, 30, 60, 20) + arrow(500, 500, 620, 45)],
  lector: [600, 420, `<path d="M0 0h600v420H0z" fill="#0c1828"/>${text("RA", 50, 110, 74, "#9fb2c8", "start", 600)}<path d="M50 330h500" stroke="#2a3d55" stroke-width="26" stroke-linecap="round"/><path d="M50 330h390" stroke="${A}" stroke-width="26" stroke-linecap="round"/>${text("Blanco", 50, 240, 110, W)}`],
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const font = readFileSync(join(fonts, "Overpass.ttf")).toString("base64");
for (const [name, [w, h, body]] of Object.entries(FACES)) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>@font-face{font-family:O;src:url(data:font/ttf;base64,${font});font-weight:100 900}*{margin:0}svg{display:block}text{font-family:O}</style><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, `${name}.png`), omitBackground: true });
}
await browser.close();
