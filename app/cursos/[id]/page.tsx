import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import CrearLeccionForm from "@/components/CrearLeccionForm";
import BotonEliminar from "@/components/BotonEliminar";
import BotonEditar from "@/components/BotonEditar";
import BotonAccion from "@/components/BotonAccion";
import { clasesBoton } from "@/components/ui/Boton";
import Chip from "@/components/ui/Chip";
import {
  NIVELES,
  OPC_EJEMPLO,
  OPC_FUENTES,
  OPC_HERRAMIENTA,
  etiqueta,
  normalizarEjemplo,
  aplicaEjemplo,
} from "@/lib/kickoff";
import { verificarLeccion } from "@/lib/preparacion";

export const dynamic = "force-dynamic";

export default async function CursoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const curso = await prisma.curso.findUnique({
    where: { id },
    include: {
      lecciones: { orderBy: { numero: "asc" }, include: { diapositivas: true } },
      fuentes: { select: { id: true, aprobada: true, estadoIndexado: true } },
      _count: { select: { fuentes: true, decisiones: true } },
    },
  });

  if (!curso) notFound();

  const campoFicha = "text-sm";
  const modoEjemplo = normalizarEjemplo(curso.ejemploIntegrador);
  const accion = `${clasesBoton("secundario", true)}`;

  return (
    <div className="max-w-3xl mx-auto py-16 px-6">
      <Link href="/" className="text-sm text-texto-suave">&larr; Cursos</Link>

      <div className="flex flex-wrap justify-between items-start mt-2 mb-4 gap-3">
        <h1 className="break-words min-w-0">
          {curso.linea}_{curso.nivel}_{curso.titulo}_{curso.periodo}
        </h1>
        <div className="flex gap-3">
          <BotonEditar
            url={`/api/cursos/${curso.id}`}
            titulo="Editar ficha del curso"
            texto="Editar ficha"
            campos={[
              { key: "linea", label: "Línea (ej. CON)" },
              { key: "titulo", label: "Título" },
              { key: "nivel", label: "Nivel", type: "select", opciones: NIVELES },
              { key: "periodo", label: "Periodo (ej. 2026-2)" },
              { key: "ejemploIntegrador", label: "Ejemplo integrador", type: "select", opciones: OPC_EJEMPLO },
              { key: "ejemploDesc", label: "Descripción del ejemplo integrador", type: "largo", opcional: true },
              { key: "duracionObjetivo", label: "Duración objetivo por lección", opcional: true },
              { key: "fuentesEstado", label: "Estado de las fuentes", type: "select", opciones: OPC_FUENTES },
              { key: "herramienta", label: "Herramienta de destino", type: "select", opciones: OPC_HERRAMIENTA },
              { key: "temario", label: "Temario", type: "largo", opcional: true },
            ]}
            valores={{
              linea: curso.linea,
              titulo: curso.titulo,
              nivel: curso.nivel,
              periodo: curso.periodo,
              ejemploIntegrador: normalizarEjemplo(curso.ejemploIntegrador),
              ejemploDesc: curso.ejemploDesc,
              duracionObjetivo: curso.duracionObjetivo,
              fuentesEstado: curso.fuentesEstado,
              herramienta: curso.herramienta,
              temario: curso.temario,
            }}
          />
          <BotonEliminar
            url={`/api/cursos/${curso.id}`}
            mensaje={`¿Eliminar el curso "${curso.titulo}"? Se borrarán también sus lecciones, diapositivas, capas, fuentes, bitácora y registros de uso de IA. Esta acción no se puede deshacer.`}
            redirigirA="/"
            texto="Eliminar curso"
          />
        </div>
      </div>

      <nav aria-label="Acciones del curso" className="flex flex-wrap gap-3 mb-8">
        <a href={`/api/export/${curso.id}/excel`} className={clasesBoton("primario", true)}>
          Exportar a Excel
        </a>
        <a href={`/api/export/${curso.id}/word`} className={`${clasesBoton("secundario", true)}`}>
          Exportar a Word
        </a>
        <Link href={`/cursos/${curso.id}/fuentes`} className={accion}>
          Fuentes ({curso._count.fuentes})
        </Link>
        <Link href={`/cursos/${curso.id}/bitacora`} className={accion}>
          Bitácora ({curso._count.decisiones})
        </Link>
        <Link href={`/cursos/${curso.id}/busqueda`} className={accion}>
          Probar búsqueda
        </Link>
        <Link href={`/cursos/${curso.id}/costos`} className={accion}>
          Costos de IA
        </Link>
      </nav>

      <section className="tarjeta mb-8 space-y-1">
        <h2 className="etiqueta mb-2">Ficha del curso</h2>
        <p className={campoFicha}>
          <span className="font-bold">Ejemplo integrador:</span>{" "}
          {etiqueta(OPC_EJEMPLO, normalizarEjemplo(curso.ejemploIntegrador))}
          {curso.ejemploDesc && ` — ${curso.ejemploDesc}`}
        </p>
        <p className={campoFicha}>
          <span className="font-bold">Duración objetivo por lección:</span>{" "}
          {curso.duracionObjetivo || "sin definir"}
        </p>
        <p className={campoFicha}>
          <span className="font-bold">Fuentes:</span> {etiqueta(OPC_FUENTES, curso.fuentesEstado)}
        </p>
        <p className={campoFicha}>
          <span className="font-bold">Herramienta de destino:</span>{" "}
          {etiqueta(OPC_HERRAMIENTA, curso.herramienta)}
        </p>
        {curso.temario && (
          <details className="pt-1">
            <summary className="text-sm font-bold">Temario</summary>
            <p className="text-sm whitespace-pre-wrap mt-1">{curso.temario}</p>
          </details>
        )}
      </section>

      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-lg">Arquitectura del curso</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Chip
            estado={curso.arquitecturaAprobada ? "exito" : "aviso"}
            simbolo={curso.arquitecturaAprobada ? "✓" : "!"}
          >
            {curso.arquitecturaAprobada ? "Aprobada" : "Pendiente de aprobación"}
          </Chip>
          {curso.arquitecturaAprobada ? (
            <BotonAccion
              url={`/api/cursos/${curso.id}`}
              body={{ arquitecturaAprobada: false }}
              texto="Reabrir"
              confirmar="¿Reabrir la arquitectura para modificarla?"
            />
          ) : (
            <BotonAccion
              url={`/api/cursos/${curso.id}`}
              body={{ arquitecturaAprobada: true }}
              texto="Aprobar arquitectura"
              estilo="boton"
              confirmar="¿Aprobar la arquitectura? Después de aprobarla se guioniza lección por lección."
            />
          )}
        </div>
      </div>

      <CrearLeccionForm cursoId={curso.id} siguienteNumero={curso.lecciones.length + 1} />

      <ul className="mt-8 space-y-4">
        {curso.lecciones.map((leccion) => (
          <li key={leccion.id} className="ficha flex flex-wrap justify-between items-start gap-3">
            <div className="space-y-1 min-w-0">
              <Link href={`/lecciones/${leccion.id}`} className="font-bold">
                Lección {leccion.numero}: {leccion.titulo}
              </Link>
              {aplicaEjemplo(curso.ejemploIntegrador, leccion.usaEjemplo) && (
                <div>
                  <Chip estado="info">Ejemplo integrador</Chip>
                </div>
              )}
              {leccion.objetivo && <p className="text-sm">{leccion.objetivo}</p>}
              <p className="text-sm text-texto-suave">
                {leccion.diapositivas.length} diapositiva(s)
                {leccion.duracion && ` · Duración estimada: ${leccion.duracion}`}
              </p>
              {(() => {
                const estado = verificarLeccion(
                  curso,
                  { ...leccion, cantidadDiapositivasExistentes: leccion.diapositivas.length },
                  curso.fuentes
                );
                return (
                  <Link
                    href={`/lecciones/${leccion.id}/especificaciones`}
                    className="inline-flex items-center gap-2 text-[13px] font-bold"
                  >
                    <span aria-hidden className={`simbolo ${estado.listo ? "estado-exito" : "estado-aviso"}`}>
                      {estado.listo ? "✓" : "!"}
                    </span>
                    {estado.listo ? "Lista para generar" : "Faltan requisitos para generar"}
                  </Link>
                );
              })()}
            </div>
            <div className="flex gap-3">
              <BotonEditar
                url={`/api/lecciones/${leccion.id}`}
                titulo="Editar lección"
                campos={[
                  { key: "numero", label: "Número", type: "number" },
                  { key: "titulo", label: "Título" },
                  { key: "objetivo", label: "Objetivo", type: "largo", opcional: true },
                  { key: "duracion", label: "Duración estimada", opcional: true },
                  ...(modoEjemplo === "lecciones"
                    ? [
                        {
                          key: "usaEjemplo",
                          label: "Ejemplo integrador en esta lección",
                          type: "select" as const,
                          opciones: [
                            { valor: "no", label: "No" },
                            { valor: "si", label: "Sí" },
                          ],
                        },
                      ]
                    : []),
                ]}
                valores={{
                  numero: leccion.numero,
                  titulo: leccion.titulo,
                  objetivo: leccion.objetivo,
                  duracion: leccion.duracion,
                  usaEjemplo: leccion.usaEjemplo ? "si" : "no",
                }}
              />
              <BotonEliminar
                url={`/api/lecciones/${leccion.id}`}
                mensaje={`¿Eliminar la lección "${leccion.titulo}"? Se borrarán también sus diapositivas y capas. Esta acción no se puede deshacer.`}
              />
            </div>
          </li>
        ))}
        {curso.lecciones.length === 0 && (
          <p className="text-texto-suave">Aún no hay lecciones en este curso.</p>
        )}
      </ul>
    </div>
  );
}
