// Next 16: "proxy" es el antiguo "middleware". Protege con autenticación básica todas las
// páginas y todas las rutas de /api. Solo quedan fuera los recursos estáticos.
import { NextResponse, type NextRequest } from "next/server";
import { verificarAcceso } from "@/lib/accesoBasico";

export function proxy(request: NextRequest) {
  const r = verificarAcceso(request.headers.get("authorization"), {
    APP_USUARIO: process.env.APP_USUARIO,
    APP_CLAVE: process.env.APP_CLAVE,
    NODE_ENV: process.env.NODE_ENV,
  });
  if (r.permitido) return NextResponse.next();
  return new NextResponse(r.mensaje, {
    status: r.estado,
    headers: { ...r.cabeceras, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
