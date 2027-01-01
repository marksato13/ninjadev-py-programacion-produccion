import type { NextConfig } from "next";

/* Solo se carga y se consulta lo propio: un guion ajeno ni entra ni puede sacar datos.
   `unsafe-inline` hace falta porque Next escribe guiones en la página y estas se sirven ya hechas, sin `nonce`. */
const own = process.env.NODE_ENV === "production"
  ? ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "object-src 'none'"]
  : [];

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  /* Las direcciones de antes de que el sistema pasara a `/sistema`: siguen en favoritos y mensajes. */
  redirects: async () => [
    { source: "/:pantalla(correo|pedidos|programa|reprogramar|personas|hoja|avance|ajustes)", destination: "/sistema/:pantalla", permanent: false },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: [...own, "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"].join("; ") },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default config;
