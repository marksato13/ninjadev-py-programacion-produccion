import type { ReactNode } from "react";

import { AppShell } from "@/components/shell";
import { requireUser } from "@/lib/current-user";

export default async function SystemLayout({ children }: { children: ReactNode }) {
  return <AppShell user={await requireUser()}>{children}</AppShell>;
}
