import type { Metadata } from "next";

import { Installations } from "@/components/screens/shipping";

export const metadata: Metadata = { title: "Instalaciones" };

export default function Page() {
  return <Installations />;
}
