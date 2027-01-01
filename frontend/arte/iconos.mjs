/* Escribe `components/icon-paths.ts` con los iconos que usa el sistema.
   node arte/iconos.mjs <carpeta assets de @phosphor-icons/core>   (Phosphor Icons, licencia MIT) */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DUOTONE = {
  home: "house", request: "tray", quote: "invoice", client: "buildings", mail: "envelope-simple", order: "clipboard-text", week: "calendar-dots", shift: "swap",
  box: "warehouse", cart: "shopping-cart", truck: "factory", people: "users-three", sheet: "printer", quality: "seal-check", send: "truck", install: "traffic-sign",
  progress: "chart-bar", wrench: "wrench", gauge: "chart-line-up", globe: "globe-simple", settings: "gear-six", bell: "bell", user: "user", lock: "lock-simple",
  eye: "eye", "eye-off": "eye-slash", trash: "trash", warning: "warning", info: "info", done: "check-circle", clock: "clock", phone: "phone", place: "map-pin",
  ruler: "ruler", beam: "headlights", "beam-off": "moon-stars", hourglass: "hourglass-medium", target: "target",
};
const BOLD = { search: "magnifying-glass", menu: "list", close: "x", left: "caret-left", right: "caret-right", check: "check", filter: "funnel-simple", plus: "plus", minus: "minus", moon: "moon", sun: "sun", pause: "pause", play: "play", whatsapp: "whatsapp-logo" };

const assets = process.argv[2];
const inner = (style, name) => readFileSync(join(assets, style, `${name}-${style}.svg`), "utf8").replace(/^[\s\S]*?<svg[^>]*>/, "").replace("</svg>", "").trim();
const rows = [...Object.entries(DUOTONE).map(([k, n]) => [k, inner("duotone", n)]), ...Object.entries(BOLD).map(([k, n]) => [k, inner("bold", n)])];
writeFileSync("components/icon-paths.ts", `/* Generado por arte/iconos.mjs. Phosphor Icons, © 2023 Phosphor Icons, licencia MIT. */
export const PATHS = {
${rows.map(([k, body]) => `  ${/^\w+$/.test(k) ? k : `"${k}"`}: ${JSON.stringify(body)},`).join("\n")}
} as const;
`);
