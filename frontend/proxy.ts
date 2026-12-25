import { NextResponse, type NextRequest } from "next/server";

import { apiUrl, COOKIE } from "@/lib/session";

/** Lleva `/api` al servidor y recuerda a qué pantalla se iba. No decide quién entra: eso lo comprueba la API en cada petición. */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.rewrite(new URL(pathname.slice(4) + search, apiUrl(process.env)));
  if (request.method !== "GET" || request.cookies.has(COOKIE)) return NextResponse.next();
  const url = new URL("/acceso", request.url);
  if (pathname !== "/") url.searchParams.set("volver", pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/api/:path*", "/", "/correo", "/pedidos", "/programa", "/reprogramar", "/personas", "/hoja", "/avance", "/ajustes"] };
