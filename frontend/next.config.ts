import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  /* Las direcciones de antes de que el sistema pasara a `/sistema`: siguen en favoritos y mensajes. */
  redirects: async () => [
    { source: "/", destination: "/sistema", permanent: false },
    { source: "/:pantalla(correo|pedidos|programa|reprogramar|personas|hoja|avance|ajustes)", destination: "/sistema/:pantalla", permanent: false },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    },
  ],
};

export default config;
