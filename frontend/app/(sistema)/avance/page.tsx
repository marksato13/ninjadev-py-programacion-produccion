import type { Metadata } from "next";

import { Board } from "@/components/screens/board";

export const metadata: Metadata = { title: "Tablero de avance" };

export default function Page() {
  return <Board />;
}
