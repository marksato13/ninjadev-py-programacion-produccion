import type { Metadata } from "next";

import { Reschedule } from "@/components/screens/reschedule";

export const metadata: Metadata = { title: "Reprogramar" };

export default async function Page({ searchParams }: { searchParams: Promise<{ opp?: string; vista?: string }> }) {
  const { opp, vista } = await searchParams;
  return <Reschedule key={`${opp}-${vista}`} initialOpp={typeof opp === "string" ? opp : undefined} waits={vista === "esperas"} />;
}
