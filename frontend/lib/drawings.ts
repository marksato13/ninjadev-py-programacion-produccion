/** Dibujos disponibles para productos y artículos. El nombre se guarda en la base. */
export const DRAWINGS = {
  reglamentaria: "Señal de pare", preventiva: "Rombo de curva", informativa: "Panel de destino", elevada: "Pórtico", calle: "Placa de calle",
  obra: "Señal de obra", poste: "Postes", cono: "Conos y barrera", pavimento: "Líneas de carril", ciclovia: "Ciclovía", bahias: "Plazas de estacionamiento",
  cebra: "Paso de cebra", tacha: "Tachas", barrera: "Barrera", amortiguador: "Amortiguador", guardavia: "Guardavía", terminal: "Terminal de barrera",
  salida: "Salida fotoluminiscente", luminosa: "Caja de luz", seguridad: "Señales de seguridad", mineria: "Señal de mina", tuberia: "Tubería",
  residuos: "Rombo de riesgo", orientacion: "Orientación de estacionamiento", tope: "Tope de caucho", reductor: "Reductor", columna: "Protector de columna",
  bolardo: "Bolardos", espejo: "Espejo convexo", medicion: "Medición", instalacion: "Instalación",
} as const;

export type DrawingName = keyof typeof DRAWINGS;
export const isDrawing = (name: string): name is DrawingName => Object.hasOwn(DRAWINGS, name);
