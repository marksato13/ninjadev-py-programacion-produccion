import { isDrawing } from "@/lib/drawings";

/* eslint-disable @next/next/no-img-element -- ya van en WebP y en dos tamaños */

/** Imagen de un producto, hecha con modelos propios (`arte/renders.py`). Es decorativa: el nombre va siempre escrito al lado. */
export function Drawing({ name, large }: { name: string; large?: boolean }) {
  const file = `/dibujos/${isDrawing(name) ? name : "preventiva"}`;
  return (
    <img className="drawing" src={`${file}-420.webp`} srcSet={`${file}-420.webp 420w, ${file}-1000.webp 1000w`} sizes={large ? "(width < 900px) 92vw, 620px" : "(width < 900px) 46vw, 300px"}
      width={1000} height={800} alt="" loading={large ? "eager" : "lazy"} decoding="async" />
  );
}
