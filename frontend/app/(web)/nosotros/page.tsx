import type { Metadata } from "next";

import { Drawing } from "@/components/site/drawing";
import { AskBand, GuideHead } from "@/components/site/pieces";

export const metadata: Metadata = { title: "Nosotros", description: "Qué hace Sendalba, su misión, su visión y cómo trabaja." };

const VALUES = [
  { title: "Exclusividad", text: "Cada proyecto tiene su vía, su clima y su público. Diseñamos la señal para ese lugar, no para un catálogo." },
  { title: "Flexibilidad", text: "Las obras cambian de fecha y de alcance. Reprogramamos y te decimos qué se mueve y qué no." },
  { title: "Creatividad", text: "Cuando la solución de siempre no entra en el sitio, probamos otra forma de sostenerla, fijarla o iluminarla." },
  { title: "Integridad", text: "Si una señal no hace falta, lo decimos. Si algo salió mal, también." },
];
const STEPS = [
  { title: "Se corta el soporte", text: "Aluminio, fibra, panel compuesto o acero, según dónde va la señal." },
  { title: "Se prepara la superficie", text: "Limpieza y lijado. De este paso depende cuánto dura la lámina pegada." },
  { title: "Se imprime y se lamina", text: "Los colores se controlan contra una muestra aprobada antes de imprimir todo el lote." },
  { title: "Se arma", text: "Lámina, perfiles y sujeciones. Los paneles grandes se prueban montados en la planta." },
  { title: "Se revisa y se embala", text: "Medidas, textos, color y cantidad. Lo que no pasa vuelve al paso que corresponde." },
];

export default function AboutPage() {
  return (
    <>
      <GuideHead title="Nosotros" drawing="elevada">Trabajamos para que quien conduce, camina o entra a una planta sepa a tiempo qué hacer.</GuideHead>
      <section className="wrap purpose">
        <div><h2>Misión</h2><p>Dar soluciones completas de señalización vial, industrial, corporativa y de seguridad, con un equipo especializado que cumple las normas vigentes y mejora su forma de trabajar.</p></div>
        <div><h2>Visión</h2><p>Ser la empresa de señalización en la que más se confía en el país, por la calidad de lo que entrega y por cumplir la fecha acordada.</p></div>
      </section>
      <section className="wrap values">
        <h2>Cómo decidimos</h2>
        <dl>{VALUES.map((v) => <div key={v.title}><dt>{v.title}</dt><dd>{v.text}</dd></div>)}</dl>
      </section>
      <section className="process">
        <div className="wrap">
          <div><h2>Cómo se hace una señal</h2><p>Cinco pasos, todos en la misma planta. Si uno falla, los siguientes no lo arreglan.</p><Drawing name="reglamentaria" large /></div>
          <ol>{STEPS.map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
        </div>
      </section>
      <AskBand title="¿Tienes un proyecto?" text="Cuéntanos qué necesitas y para cuándo." />
    </>
  );
}
