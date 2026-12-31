/** Escudo de ruta con una N cuya diagonal es una carretera. Marca ficticia y dibujo propio. */
export const LOGO_MARK = `<path d="M24 2 44 8v18c0 11-9 17-20 20C13 43 4 37 4 26V8z" fill="#0b5a3c"/><path d="M24 5.500 41 10.500V26c0 9-7.500 14-17 17C14.500 40 7 35 7 26V10.500z" fill="none" stroke="#fff" stroke-width="1.800"/><path d="M14 34V14l20 20V14" fill="none" stroke="#fff" stroke-width="5.500" stroke-linejoin="bevel"/><path d="m16 16 16 16" stroke="#f7a600" stroke-width="1.600" stroke-dasharray="3.400 2.800"/>`;

/** `on` es el fondo sobre el que va. */
export function Logo({ on, size = 40 }: { on: "dark" | "light"; size?: number }) {
  return (
    <span className={`logo on-${on}`} style={{ fontSize: size * 0.72 }}>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO_MARK }} />
      Nortevía
    </span>
  );
}
