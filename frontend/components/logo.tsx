import Image from "next/image";

import type { Brand } from "@/lib/brand";

/** `on` es el fondo sobre el que va: el logotipo blanco solo se lee sobre oscuro. */
export function Logo({ brand, on, width = 176, eager }: { brand: Brand; on: "dark" | "light"; width?: number; eager?: boolean }) {
  return <Image className="logo" src={on === "dark" ? brand.dark : brand.light} alt={brand.name} width={width} height={Math.round(width / 3)} preload={eager} />;
}
