/** Una placa con la S trazada como una vía de doble curva; el último tramo es el captafaro que se enciende. Marca ficticia y dibujo propio. */
export const LOGO_MARK = `<rect width="48" height="48" rx="11" fill="#0b53a6"/><path d="M35.500 13.500H20a5.250 5.250 0 0 0 0 10.500h8a5.250 5.250 0 0 1 0 10.500h-6.500" fill="none" stroke="#fff" stroke-width="6.500"/><path d="M12.500 31.250h6.250v6.500H12.500z" fill="#ffb300"/>`;

/** `on` es el fondo sobre el que va. */
export function Logo({ on, size = 36 }: { on: "dark" | "light"; size?: number }) {
  return (
    <span className={`logo on-${on}`} style={{ fontSize: size * 0.62 }}>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO_MARK }} />
      Sendalba
    </span>
  );
}
