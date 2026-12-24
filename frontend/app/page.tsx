import sample from "../data/sample-week.json";
import { buildWeek } from "../lib/week.ts";
import { WeekBoard } from "./week-board.tsx";

const week = buildWeek(sample);

export default function Page() {
  return (
    <>
      <header className="top">
        <p className="system">Programación de producción</p>
        <p className="sample">Datos de ejemplo, inventados</p>
      </header>
      <main>
        <h1>{week.title}</h1>
        <WeekBoard week={week} />
      </main>
    </>
  );
}
