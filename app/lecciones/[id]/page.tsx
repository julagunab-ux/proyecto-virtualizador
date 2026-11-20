import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import CrearDiapositivaForm from "@/components/CrearDiapositivaForm";
import BotonEliminar from "@/components/BotonEliminar";
import BotonEditar from "@/components/BotonEditar";
import { clasesBoton } from "@/components/ui/Boton";

export const dynamic = "force-dynamic";

export default async function LeccionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const leccion = await prisma.leccion.findUnique({
    where: { id },
    include: {
      curso: true,
      diapositivas: { orderBy: { numero: "asc" }, include: { capas: true } },
    },
  });

  if (!leccion) notFound();

  return (
    <div className="max-w-3xl mx-auto py-16 px-6">
      <Link href={`/cursos/${leccion.cursoId}`} className="text-sm text-texto-suave">
        &larr; {leccion.curso.titulo}
      </Link>

      <div className="flex flex-wrap justify-between items-start mt-2 mb-4 gap-3">
        <h1 className="min-w-0 break-words">
          Lección {leccion.numero}: {leccion.titulo}
        </h1>
        <div className="flex gap-3">
          <BotonEditar
            url={`/api/lecciones/${leccion.id}`}
            titulo="Editar lección"
            texto="Editar lección"
            campos={[
              { key: "numero", label: "Número", type: "number" },
              { key: "titulo", label: "Título" },
            ]}
            valores={{ numero: leccion.numero, titulo: leccion.titulo }}
          />
          <BotonEliminar
            url={`/api/lecciones/${leccion.id}`}
            mensaje={`¿Eliminar la lección "${leccion.titulo}"? Se borrarán también sus diapositivas y capas. Esta acción no se puede deshacer.`}
            redirigirA={`/cursos/${leccion.cursoId}`}
            texto="Eliminar lección"
          />
        </div>
      </div>

      <nav aria-label="Acciones de la lección" className="flex flex-wrap gap-3 mb-8">
        <Link
          href={`/lecciones/${leccion.id}/especificaciones`}
          className={clasesBoton("secundario", true)}
        >
          Especificaciones de generación
        </Link>
        <Link
          href={`/lecciones/${leccion.id}/generar`}
          className={clasesBoton("secundario", true)}
        >
          Generar con IA
        </Link>
      </nav>

      <CrearDiapositivaForm leccionId={leccion.id} siguienteNumero={leccion.diapositivas.length + 1} />

      <ul className="mt-8 space-y-4">
        {leccion.diapositivas.map((diapositiva) => (
          <li key={diapositiva.id} className="ficha flex flex-wrap justify-between items-start gap-3">
            <div className="min-w-0">
              <Link href={`/diapositivas/${diapositiva.id}`} className="font-bold">
                Diapositiva {diapositiva.numero}: {diapositiva.titulo}
              </Link>
              <p className="text-sm text-texto-suave">{diapositiva.capas.length} capa(s)</p>
            </div>
            <div className="flex gap-3">
              <BotonEditar
                url={`/api/diapositivas/${diapositiva.id}`}
                titulo="Editar diapositiva"
                campos={[
                  { key: "numero", label: "Número", type: "number" },
                  { key: "titulo", label: "Título" },
                ]}
                valores={{ numero: diapositiva.numero, titulo: diapositiva.titulo }}
              />
              <BotonEliminar
                url={`/api/diapositivas/${diapositiva.id}`}
                mensaje={`¿Eliminar la diapositiva "${diapositiva.titulo}"? Se borrarán también sus capas. Esta acción no se puede deshacer.`}
              />
            </div>
          </li>
        ))}
        {leccion.diapositivas.length === 0 && (
          <p className="text-texto-suave">Aún no hay diapositivas en esta lección.</p>
        )}
      </ul>
    </div>
  );
}
