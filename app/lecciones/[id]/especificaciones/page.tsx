import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { aplicaEjemplo, etiqueta, OPC_EJEMPLO, normalizarEjemplo } from "@/lib/kickoff";
import { esConsultable, verificarLeccion } from "@/lib/preparacion";
import EspecificacionesForm from "@/components/EspecificacionesForm";
import Pasos from "@/components/ui/Pasos";
import Chip, { Simbolo } from "@/components/ui/Chip";
import { clasesBoton } from "@/components/ui/Boton";
import AnilloProgreso from "@/components/ui/AnilloProgreso";

export const dynamic = "force-dynamic";

export default async function EspecificacionesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const leccion = await prisma.leccion.findUnique({
    where: { id },
    include: {
      curso: { include: { fuentes: { orderBy: { createdAt: "asc" } } } },
      _count: { select: { diapositivas: true } },
    },
  });
  if (!leccion) notFound();

  const curso = leccion.curso;

  const estado = verificarLeccion(
    curso,
    {
      objetivo: leccion.objetivo,
      duracion: leccion.duracion,
      usaEjemplo: leccion.usaEjemplo,
      numDiapositivas: leccion.numDiapositivas,
      fuentesIds: leccion.fuentesIds,
      cantidadDiapositivasExistentes: leccion._count.diapositivas,
    },
    curso.fuentes
  );

  const fuentesVista = curso.fuentes.map((f) => ({
    id: f.id,
    titulo: f.titulo,
    consultable: esConsultable(f),
    motivo: !f.aprobada ? "sin aprobar" : f.estadoIndexado !== "indexada" ? `no indexada (${f.estadoIndexado})` : "",
  }));

  const llevaEjemplo = aplicaEjemplo(curso.ejemploIntegrador, leccion.usaEjemplo);
  const requisitos = estado.verificaciones.filter((v) => v.nivel === "bloqueo");

  return (
    <div className="max-w-3xl mx-auto py-16 px-6">
      <Link href={`/lecciones/${leccion.id}`} className="text-sm text-texto-suave">
        &larr; Lección {leccion.numero}: {leccion.titulo}
      </Link>

      <h1 className="mt-2 mb-1">
        Especificaciones <span className="destacado">de la lección</span>
      </h1>
      <p className="text-sm text-texto-suave mb-6">
        Lo que se usará al generar esta lección con IA. Nada se genera desde esta pantalla.
      </p>

      <Pasos actual="Material" />

      <section className="tarjeta mb-8 text-sm space-y-1">
        <p><span className="font-bold">Objetivo:</span> {leccion.objetivo || "sin definir"}</p>
        <p><span className="font-bold">Duración estimada:</span> {leccion.duracion || "sin definir"}</p>
        <p>
          <span className="font-bold">Ejemplo integrador:</span>{" "}
          {llevaEjemplo
            ? `sí (${etiqueta(OPC_EJEMPLO, normalizarEjemplo(curso.ejemploIntegrador))})`
            : "no aplica a esta lección"}
        </p>
        <p className="text-[13px]">
          Para cambiar objetivo, duración o ejemplo integrador, usa el botón Editar de la lección.
        </p>
      </section>

      <section className="tarjeta mb-8 space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <AnilloProgreso valor={requisitos.filter((v) => v.ok).length} total={requisitos.length} etiqueta="Requisitos cumplidos" />
          <h2 className="flex flex-wrap items-center gap-3">
            <span>Verificación de insumos</span>
            <Chip estado={estado.listo ? "exito" : "error"} simbolo={estado.listo ? "✓" : "✕"}>
              {estado.listo ? "lista para generar" : "faltan requisitos"}
            </Chip>
          </h2>
        </div>
        {estado.listo && (
          <Link href={`/lecciones/${leccion.id}/generar`} className={clasesBoton("primario")}>
            Ir a generar
          </Link>
        )}
        <ul className="space-y-2">
          {estado.verificaciones.map((v, i) => (
            <li key={i} className="text-sm flex gap-2 items-start">
              <Simbolo
                tipo={v.ok ? "ok" : v.nivel === "bloqueo" ? "falla" : "aviso"}
                texto={v.ok ? "Cumple" : v.nivel === "bloqueo" ? "Falta" : "Aviso"}
              />
              <span className={v.ok ? "text-texto-suave" : ""}>
                {v.texto}
                {!v.ok && <span className="text-[13px] font-bold"> ({v.nivel === "bloqueo" ? "bloquea la generación" : "aviso"})</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <EspecificacionesForm
        leccionId={leccion.id}
        numInicial={leccion.numDiapositivas}
        notasIniciales={leccion.notas}
        asignadasIniciales={leccion.fuentesIds}
        fuentes={fuentesVista}
      />
    </div>
  );
}
