import type { DrawingName } from "./drawings.ts";

/** Contacto inventado: `.test` no existe en internet y los teléfonos son ceros. */
export const CONTACT = { email: "ventas@sendalba.test", phone: "+51 000 000 000", address: "Av. Ejemplo 123, Lima", hours: "Lunes a viernes de 8:00 a 17:30" };

/** Número con código de país y solo cifras. Vacío mientras no haya uno real: WhatsApp se abre con el mensaje escrito y cada quien elige el contacto. */
const WHATSAPP = "";
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hola, quiero cotizar una señal.")}`;

export const SITE_LINKS = [
  { href: "/nosotros", label: "Nosotros" }, { href: "/productos", label: "Productos" }, { href: "/servicios", label: "Servicios" }, { href: "/blog", label: "Blog" }, { href: "/contacto", label: "Contacto" },
];

export type Service = { id: string; name: string; drawing: DrawingName; text: string; includes: string[] };
export const SERVICES: Service[] = [
  { id: "senales", name: "Instalación de señales verticales", drawing: "instalacion", text: "Replanteo, excavación, izado y nivelación. Cada señal queda a la altura y con la orientación que pide la vía.", includes: ["Marcado de los puntos en el sitio", "Cimentación o anclaje", "Foto de cada señal instalada"] },
  { id: "guardavias", name: "Instalación de guardavías y barreras", drawing: "guardavia", text: "Hincado de postes, montaje de vigas y remate con terminales, con el solape a favor del tránsito.", includes: ["Revisión del terreno", "Ajuste de pernos y alineación", "Terminales y captafaros"] },
  { id: "tachas", name: "Colocación de tachas y tachones", drawing: "tacha", text: "Limpieza de la superficie, trazo y pegado con adhesivo para pavimento.", includes: ["Trazo según plano", "Control del secado", "Reapertura del carril"] },
  { id: "hitos", name: "Postes delineadores e hitos", drawing: "poste", text: "Delineación de curvas, bermas y accesos con hitos de concreto o postes flexibles.", includes: ["Separación según el radio de la curva", "Empotrado o fijación con pernos", "Material retrorreflectivo a dos caras"] },
  { id: "estacionamientos", name: "Estacionamientos completos", drawing: "bahias", text: "Desde el plano de distribución hasta la última flecha: pintura, topes, espejos y señales de orientación.", includes: ["Propuesta de distribución", "Demarcación y numeración", "Topes, protectores y espejos"] },
  { id: "medicion", name: "Medición de retrorreflexión", drawing: "medicion", text: "Medimos cuánta luz devuelve cada señal y te decimos cuáles hay que cambiar y cuáles todavía sirven.", includes: ["Inventario con ubicación", "Medición por color", "Informe con lo que conviene cambiar"] },
];

export type Block = { kind: "title" | "text"; text: string };
/** El texto de un artículo: párrafos separados por una línea en blanco; «## » abre un subtítulo. */
export const blocksOf = (body: string): Block[] =>
  body.split(/\r?\n\s*\r?\n/).map((part) => part.trim()).filter(Boolean)
    .map((part) => (part.startsWith("## ") ? { kind: "title", text: part.slice(3).trim() } : { kind: "text", text: part }));

export const longDate = (iso: string) => new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
