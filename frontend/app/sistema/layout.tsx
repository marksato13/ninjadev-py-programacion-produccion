import type { ReactNode } from "react";

import { SecondFactorPending } from "@/components/second-factor-pending";
import { AppShell } from "@/components/shell";
import { requireUser } from "@/lib/current-user";

export default async function SystemLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return user.setup_pending ? <SecondFactorPending role={user.role_name} /> : <AppShell user={user}>{children}</AppShell>;
}
