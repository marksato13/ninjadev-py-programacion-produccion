import type { Metadata } from "next";

import { Mailbox } from "@/components/screens/mailbox";

export const metadata: Metadata = { title: "Correo" };

export default function Page() {
  return <Mailbox />;
}
