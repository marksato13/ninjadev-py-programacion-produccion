import type { ReactNode } from "react";

import { AppShell } from "@/components/shell";
import { getBrand } from "@/lib/brand";
import { requireUser } from "@/lib/current-user";

export default async function SystemLayout({ children }: { children: ReactNode }) {
  return <AppShell user={await requireUser()} brand={getBrand()}>{children}</AppShell>;
}
