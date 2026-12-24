/** Carretera en perspectiva: líneas de borde y eje discontinuo, lo que la planta fabrica y pinta. */
export function Road() {
  const dashes = [[318, 344], [364, 402], [430, 484], [524, 602], [660, 780]];
  const half = (y: number) => 1.5 + ((y - 300) / 500) * 15;
  return (
    <svg className="road" viewBox="0 300 800 500" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <path d="M0 300H800V800H0Z" fill="#232322" />
      <path d="M385 300H415L860 800H-60Z" fill="#3a3a39" />
      <path d="M385 300H389L-10 800H-60Z M411 300H415L860 800H810Z" fill="#f7a600" />
      {dashes.map(([a, b]) => <path key={a} d={`M${400 - half(a)} ${a}H${400 + half(a)}L${400 + half(b)} ${b}H${400 - half(b)}Z`} fill="#fff" />)}
    </svg>
  );
}
