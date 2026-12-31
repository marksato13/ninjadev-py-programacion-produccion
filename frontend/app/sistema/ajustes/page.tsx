import type { Metadata } from "next";

import { Settings, type View } from "@/components/screens/settings";

export const metadata: Metadata = { title: "Ajustes y registro" };

const VIEWS: View[] = ["registro", "feriados", "catalogo", "correo", "cuentas", "permisos"];

export default async function Page({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const { vista } = await searchParams;
  const view = VIEWS.find((v) => v === vista) ?? "registro";
  return <Settings key={view} initial={view} />;
}
