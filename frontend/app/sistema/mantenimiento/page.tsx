import type { Metadata } from "next";

import { Maintenance } from "@/components/screens/maintenance";

export const metadata: Metadata = { title: "Mantenimiento" };

export default function Page() {
  return <Maintenance />;
}
