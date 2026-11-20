import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const capa = await prisma.capa.findUnique({
    where: { id },
    include: { items: { orderBy: { orden: "asc" } } },
  });

  if (!capa) {
    return NextResponse.json({ error: "Capa no encontrada" }, { status: 404 });
  }

  return NextResponse.json(capa);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const camposPermitidos = [
    "numero",
    "estado",
    "explicacion",
    "visual",
    "interaccion",
    "audio",
    "duracion",
    "nombreArchivo",
    "triggers",
    "extra",
  ];

  const actual = await prisma.capa.findUnique({
    where: { id },
    select: { estado: true, generacion: true, generadaEn: true },
  });
  if (!actual) {
    return NextResponse.json({ error: "Capa no encontrada" }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  for (const campo of camposPermitidos) {
    if (campo in body) data[campo] = body[campo];
  }

  // Revisión obligatoria: una capa generada por IA no se aprueba sin confirmar que se revisaron citas y alertas.
  // Las capas manuales se aprueban como siempre.
  if (body.estado === "aprobada" && actual.estado !== "aprobada" && actual.generacion === "generada") {
    if (body.revisada !== true) {
      return NextResponse.json(
        { error: "Debes confirmar la revisión de las citas y alertas antes de aprobar.", requiereRevision: true },
        { status: 409 }
      );
    }
    data.revisadaEn = new Date();
  }

  // Brief editable: una capa manual con brief pasa a "pendiente" para poder generarse con IA.
  if (typeof body.brief === "string") {
    const brief = body.brief.trim().slice(0, 600);
    data.brief = brief;
    if (actual.estado !== "aprobada") {
      if (actual.generacion === "" && brief) data.generacion = "pendiente";
      // Si se vacía el brief de una capa que nunca se generó, vuelve a ser manual.
      if (actual.generacion === "pendiente" && !brief && !actual.generadaEn) data.generacion = "";
    }
  }

  const capa = await prisma.capa.update({
    where: { id },
    data,
  });

  return NextResponse.json(capa);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  await prisma.item.deleteMany({ where: { capaId: id } });
  await prisma.capa.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}