import { NextResponse, type NextRequest } from "next/server";

import { COOKIE } from "@/lib/session";

/** Recuerda a qué pantalla se iba. No decide quién entra: eso lo comprueba `requireUser` en el servidor. */
export function proxy(request: NextRequest) {
  if (request.method !== "GET" || request.cookies.has(COOKIE)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const url = new URL("/acceso", request.url);
  if (pathname !== "/") url.searchParams.set("volver", pathname + search);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/", "/pedidos", "/programa", "/reprogramar", "/personas", "/hoja", "/avance"] };
