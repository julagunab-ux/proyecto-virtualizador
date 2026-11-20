import Link from "next/link";
import { prisma } from "@/lib/prisma";
import BotonEliminar from "@/components/BotonEliminar";
import BotonEditar from "@/components/BotonEditar";
import { clasesBoton } from "@/components/ui/Boton";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cursos = await prisma.curso.findMany({
    orderBy: { createdAt: "desc" },
    include: { lecciones: true },
  });

  return (
    <div className="max-w-3xl mx-auto py-16 px-6">
      <h1 className="mb-6">Cursos</h1>

      <div className="flex flex-wrap items-center gap-4">
        <Link href="/cursos/nuevo" className={clasesBoton("primario")}>
          + Nuevo curso (cuestionario de inicio)
        </Link>
        {process.env.NODE_ENV !== "production" && (
          <Link href="/diagnostico-ia" className="text-sm font-bold">
            Diagnóstico de IA
          </Link>
        )}
      </div>

      <ul className="mt-8 space-y-4">
        {cursos.map((curso) => (
          <li key={curso.id} className="ficha flex flex-wrap justify-between items-start gap-3">
            <div className="min-w-0">
              <Link href={`/cursos/${curso.id}`} className="font-bold break-words">
                {curso.linea}_{curso.nivel}_{curso.titulo}_{curso.periodo}
              </Link>
              <p className="text-sm text-texto-suave">
                {curso.lecciones.length} lección(es)
              </p>
            </div>
            <div className="flex gap-3">
              <BotonEditar
                url={`/api/cursos/${curso.id}`}
                titulo="Editar curso"
                campos={[
                  { key: "linea", label: "Línea (ej. CON)" },
                  { key: "titulo", label: "Título" },
                  { key: "nivel", label: "Nivel", type: "select", opciones: ["FUN", "INT", "AVA"] },
                  { key: "periodo", label: "Periodo (ej. 2026-2)" },
                ]}
                valores={{ linea: curso.linea, titulo: curso.titulo, nivel: curso.nivel, periodo: curso.periodo }}
              />
              <BotonEliminar
                url={`/api/cursos/${curso.id}`}
                mensaje={`¿Eliminar el curso "${curso.titulo}"? Se borrarán también todas sus lecciones, diapositivas y capas. Esta acción no se puede deshacer.`}
              />
            </div>
          </li>
        ))}
        {cursos.length === 0 && (
          <p className="text-texto-suave">Aún no hay cursos creados.</p>
        )}
      </ul>
    </div>
  );
}
