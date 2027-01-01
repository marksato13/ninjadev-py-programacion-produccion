/* eslint-disable @next/next/no-img-element -- ya van en WebP y en dos tamaños */
type Name = "via-faros" | "via-noche";

/** La vía de noche, con los faros encendidos o apagados. Imagen propia: `arte/renders.py`. */
export const Road = ({ name, first }: { name: Name; first?: boolean }) => (
  <img className={name} src={`/portada/${name}-1200.webp`} srcSet={`/portada/${name}-1200.webp 1200w, /portada/${name}-2400.webp 2400w`} sizes="(height > 900px) 190vh, max(100vw, 1400px)"
    width={2400} height={1250} alt="" fetchPriority={first ? "high" : undefined} decoding={first ? "sync" : "async"} />
);
