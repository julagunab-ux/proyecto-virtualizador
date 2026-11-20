import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { briefDeCapa, type EstructuraIA } from "@/lib/generacion";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const leccion = await prisma.leccion.findUnique({
    where: { id },
    include: { _count: { select: { diapositivas: true } } },
  });
  if (!leccion) return NextResponse.json({ error: "Lección no encontrada" }, { status: 404 });

  if (leccion._count.diapositivas > 0) {
    return NextResponse.json({ error: "La lección ya tiene diapositivas" }, { status: 409 });
  }

  const estructura = leccion.estructuraPropuesta as unknown as EstructuraIA | null;
  if (!estructura || !Array.isArray(estructura.diapositivas)) {
    return NextResponse.json({ error: "No hay una estructura propuesta para aprobar" }, { status: 400 });
  }

  // Consecutivo de audio para toda la lección en orden natural (diapositiva 1 y sus capas, luego la 2...).
  // Queda fijo aunque después se agreguen o borren capas.
  let contador = 0;

  await prisma.$transaction([
    ...estructura.diapositivas.map((dia, i) =>
      prisma.diapositiva.create({
        data: {
          numero: i + 1,
          titulo: dia.titulo,
          leccionId: id,
          capas: {
            create: dia.capas.map((capa, j) => ({
              numero: `${i + 1}.${j + 1}`,
              interaccion: capa.interaccion,
              estado: "borrador",
              brief: briefDeCapa(dia, capa),
              generacion: "pendiente",
              parteAudio: ++contador,
              triggers: [],
              extra: {},
            })),
          },
        },
      })
    ),
    prisma.leccion.update({
      where: { id },
      data: { estructuraPropuesta: Prisma.DbNull, estructuraEn: null },
    }),
    prisma.decision.create({
      data: {
        cursoId: leccion.cursoId,
        tipo: "cambio",
        leccionRef: `Lección ${leccion.numero}: ${leccion.titulo}`,
        texto: `Estructura generada con IA y aprobada: ${estructura.diapositivas.length} diapositivas, ${estructura.diapositivas.reduce((a, d) => a + d.capas.length, 0)} capas.`,
      },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
