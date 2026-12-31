import type { Metadata } from "next";

import { Dispatches } from "@/components/screens/shipping";

export const metadata: Metadata = { title: "Despachos" };

export default function Page() {
  return <Dispatches />;
}
