import type { Metadata } from "next";

import { Management } from "@/components/screens/management";

export const metadata: Metadata = { title: "Indicadores" };

export default function Page() {
  return <Management />;
}
