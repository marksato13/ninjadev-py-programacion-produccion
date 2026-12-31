import type { Metadata } from "next";

import { Quality } from "@/components/screens/quality";

export const metadata: Metadata = { title: "Calidad" };

export default function Page() {
  return <Quality />;
}
