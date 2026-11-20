import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { verificarLeccion } from "@/lib/preparacion";
import GenerarLeccion from "@/components/GenerarLeccion";
import Pasos from "@/components/ui/Pasos";
import Aviso from "@/components/ui/Aviso";
import { Simbolo } from "@/components/ui/Chip";
import { clasesBoton } from "@/components/ui/Boton";
import type { EstructuraIA } from "@/lib/generacion";

export const dynamic = "force-dynamic";

export default async function GenerarPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const leccion = await prisma.leccion.findUnique({
    where: { id },
    include: {
      curso: { include: { fuentes: true } },
      diapositivas: {
        orderBy: { numero: "asc" },
        include: { capas: true },
      },
    },
  });
  if (!leccion) notFound();

  const capas = leccion.diapositivas.flatMap((d) =>
    [...d.capas]
      .sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
      .map((c) => ({
        id: c.id,
        numero: c.numero,
        interaccion: c.interaccion,
        generacion: c.generacion,
        estado: c.estado,
        errorGeneracion: c.errorGeneracion,
        numCitas: Array.isArray(c.citas) ? c.citas.length : 0,
        numAlertas: Array.isArray(c.alertas) ? c.alertas.length : 0,
      }))
  );

  const tieneDiapositivas = leccion.diapositivas.length > 0;

  const estado = verificarLeccion(
    leccion.curso,
    {
      objetivo: leccion.objetivo,
      duracion: leccion.duracion,
      usaEjemplo: leccion.usaEjemplo,
      numDiapositivas: leccion.numDiapositivas,
      fuentesIds: leccion.fuentesIds,
      cantidadDiapositivasExistentes: tieneDiapositivas ? 1 : 0, // aquí no se usa como aviso
    },
    leccion.curso.fuentes
  );

  const bloqueos = estado.verificaciones.filter((v) => !v.ok && v.nivel === "bloqueo");

  return (
    <div className="max-w-3xl mx-auto py-16 px-6">
      <Link href={`/lecciones/${leccion.id}`} className="text-sm text-texto-suave">
        &larr; Lección {leccion.numero}: {leccion.titulo}
      </Link>

      <h1 className="mt-2 mb-1">
        Generar <span className="destacado">con IA</span>
      </h1>
      <p className="text-sm text-texto-suave mb-6">
        Herramienta de destino: {leccion.curso.herramienta === "genially" ? "Genially" : "Articulate Storyline"}. Todo lo
        generado queda como borrador y requiere tu revisión.
      </p>

      <Pasos actual={tieneDiapositivas ? "Contenido" : "Estructura"} />

      {bloqueos.length > 0 ? (
        <Aviso tipo="error" className="space-y-3">
          <p className="font-bold">✕ Faltan requisitos para generar esta lección:</p>
          <ul className="space-y-2 text-sm">
            {bloqueos.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <Simbolo tipo="falla" />
                {b.texto}
              </li>
            ))}
          </ul>
          <Link href={`/lecciones/${leccion.id}/especificaciones`} className={clasesBoton("secundario", true)}>
            Ir a las especificaciones de la lección
          </Link>
        </Aviso>
      ) : (
        <GenerarLeccion
          // Al aprobar la estructura cambia la etapa: se vuelve a montar para tomar las capas nuevas.
          key={tieneDiapositivas ? "contenido" : "estructura"}
          leccionId={leccion.id}
          tieneDiapositivas={tieneDiapositivas}
          propuestaInicial={(leccion.estructuraPropuesta as unknown as EstructuraIA) ?? null}
          capasIniciales={capas}
        />
      )}
    </div>
  );
}
