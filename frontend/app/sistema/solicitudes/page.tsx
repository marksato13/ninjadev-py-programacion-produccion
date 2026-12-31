import type { Metadata } from "next";

import { Requests } from "@/components/screens/requests";

export const metadata: Metadata = { title: "Solicitudes de la web" };

export default function Page() {
  return <Requests />;
}
