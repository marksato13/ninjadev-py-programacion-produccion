import type { Metadata } from "next";

import { People } from "@/components/screens/people";

export const metadata: Metadata = { title: "Asignación de personas" };

export default function Page() {
  return <People />;
}
