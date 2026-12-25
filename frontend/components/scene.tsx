import type { Sky } from "@/lib/portal";

/** Carretera hacia los cerros, con el cielo de la hora. Dibujo propio: es lo que la planta señaliza. */
export function Scene({ sky }: { sky: Sky }) {
  const y0 = 520, x0 = 700;
  const at = (y: number) => (y - y0) / 380;
  const center = (y: number) => x0 - 90 * at(y);
  const half = (y: number) => 1 + 10 * at(y);
  const dashes = [[532, 546], [560, 580], [600, 630], [658, 702], [742, 804], [856, 900]];
  return (
    <svg className={`scene ${sky}`} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop className="sky-top" offset="0" /><stop className="sky-low" offset="1" /></linearGradient>
      </defs>
      <path d="M0 0H1440V560H0Z" fill="url(#sky)" />
      {sky === "noche" ? <path className="stars" d="M90 70h3v3h-3zM250 40h2v2h-2zM610 90h3v3h-3zM770 50h2v2h-2zM840 160h3v3h-3zM660 220h2v2h-2zM1010 40h3v3h-3zM1180 60h2v2h-2zM1390 50h3v3h-3zM30 260h2v2h-2z" /> : null}
      <circle className="sun" cx="706" cy="430" r="62" />
      <path className="far" d="M0 470 120 410 230 450 360 370 500 440 610 400 720 460 850 390 980 445 1120 360 1260 430 1360 395 1440 430V560H0Z" />
      <path className="near" d="M0 510 160 465 330 505 520 480 700 520 900 485 1080 512 1250 470 1440 500V570H0Z" />
      <path className="ground" d="M0 518H1440V900H0Z" />
      <path className="asphalt" d={`M${x0 - 9} ${y0}H${x0 + 9}L1040 900H180Z`} />
      <path className="edge" d={`M${x0 - 9} ${y0}H${x0 - 7}L232 900H196Z M${x0 + 7} ${y0}H${x0 + 9}L1024 900H988Z`} />
      <path className="dash" d={dashes.map(([a, b]) => `M${center(a) - half(a)} ${a}H${center(a) + half(a)}L${center(b) + half(b)} ${b}H${center(b) - half(b)}Z`).join("")} />
    </svg>
  );
}
