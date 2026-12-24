import type { Metadata } from "next";

import { DaySheet } from "@/components/screens/day-sheet";

export const metadata: Metadata = { title: "Hoja del día" };

export default function Page() {
  return <DaySheet />;
}
