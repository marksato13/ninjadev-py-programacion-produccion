import type { Metadata } from "next";

import { SiteEditor } from "@/components/screens/site-editor";

export const metadata: Metadata = { title: "Web pública" };

export default function Page() {
  return <SiteEditor />;
}
