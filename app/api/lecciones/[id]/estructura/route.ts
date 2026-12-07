import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { aplicaEjemplo, filtroHerramienta } from "@/lib/kickoff";
import { verificarLeccion, fuentesEfectivas } from "@/lib/preparacion";
import { buscarFuentes } from "@/lib/busqueda";
import { vistaIntentos, trazaDeError } from "@/lib/trazaIA";
import {
  mensajesEstructura,
  validarEstructura,
  pedirJSON,
  unirResultados,
  tokensEstructura,
  ErrorJSON,
} from "@/lib/generacion";
import { registrarUso, topeDiarioExcedido } from "@/lib/costos";

export const dynamic = "force-dynamic";
// Plazo de la IA (AI_PLAZO_TOTAL_MS, 120 s por defecto) más la búsqueda en fuentes y el guardado.
export const maxDuration = 150;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const instrucciones = String(body.instrucciones ?? "").slice(0, 1500);

  const leccion = await prisma.leccion.findUnique({
    where: { id },
    include: {
      curso: { include: { fuentes: true, lecciones: { orderBy: { numero: "asc" } } } },
      _count: { select: { diapositivas: true } },
    },
  });
  if (!leccion) return NextResponse.json({ error: "Lección no encontrada" }, { status: 404 });

  const curso = leccion.curso;

  if (leccion._count.diapositivas > 0) {
    return NextResponse.json(
      { error: "La lección ya tiene diapositivas. Elimínalas primero si quieres proponer una estructura nueva." },
      { status: 409 }
    );
  }

  const estado = verificarLeccion(
    curso,
    {
      objetivo: leccion.objetivo,
      duracion: leccion.duracion,
      usaEjemplo: leccion.usaEjemplo,
      numDiapositivas: leccion.numDiapositivas,
      fuentesIds: leccion.fuentesIds,
      cantidadDiapositivasExistentes: 0,
    },
    curso.fuentes
  );
  if (!estado.listo || leccion.numDiapositivas === null) {
    return NextResponse.json(
      {
        error: "La lección no está lista para generarse",
        faltan: estado.verificaciones.filter((v) => !v.ok && v.nivel === "bloqueo").map((v) => v.texto),
      },
      { status: 400 }
    );
  }
  const numDiapositivas = leccion.numDiapositivas;

  const catalogo = await prisma.interaccionCatalogo.findMany({
    where: { tipo: "interaccion", ...(filtroHerramienta(curso.herramienta) ?? {}) },
    orderBy: { nombre: "asc" },
    select: { nombre: true, guia: true },
  });
  if (catalogo.length === 0) {
    return NextResponse.json({ error: "No hay interacciones disponibles para esta herramienta" }, { status: 400 });
  }

  if (await topeDiarioExcedido(curso.id)) {
    return NextResponse.json(
      { error: "Se alcanzó el tope diario de tokens de este curso (AI_TOPE_TOKENS_DIA)." },
      { status: 429 }
    );
  }

  const t0 = Date.now();
  try {
    const efectivas = fuentesEfectivas(leccion.fuentesIds, curso.fuentes);
    const consultas = [`${leccion.titulo}. ${leccion.objetivo}`.slice(0, 500)];
    if (leccion.notas.trim()) consultas.push(leccion.notas.slice(0, 500));

    const listas = [];
    for (const q of consultas) {
      const r = await buscarFuentes(curso.id, q, 8, efectivas);
      listas.push(r.resultados);
    }
    const fragmentos = unirResultados(listas, 12);

    const mensajes = mensajesEstructura({
      herramienta: curso.herramienta,
      curso,
      arquitectura: curso.lecciones.map((l) => ({ numero: l.numero, titulo: l.titulo, objetivo: l.objetivo })),
      leccion: {
        numero: leccion.numero,
        titulo: leccion.titulo,
        objetivo: leccion.objetivo,
        duracion: leccion.duracion,
        notas: leccion.notas,
        llevaEjemplo: aplicaEjemplo(curso.ejemploIntegrador, leccion.usaEjemplo),
      },
      numDiapositivas,
      catalogo,
      fragmentos,
      instrucciones,
    });

    const { dato, modelo, uso, ms, intentos } = await pedirJSON(
      mensajes,
      (d) => validarEstructura(d, numDiapositivas, catalogo.map((c) => c.nombre)),
      { temperatura: 0.5, maxTokens: tokensEstructura(numDiapositivas) }
    );

    await prisma.leccion.update({
      where: { id },
      data: { estructuraPropuesta: dato, estructuraEn: new Date() },
    });

    const traza = vistaIntentos(intentos);
    await registrarUso({
      cursoId: curso.id,
      leccionId: leccion.id,
      tipo: "estructura",
      modelo,
      tokensEntrada: uso.tokensEntrada,
      tokensSalida: uso.tokensSalida,
      ms,
      ok: true,
      intentos: traza,
    });

    return NextResponse.json({ estructura: dato, modelo, traza });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : "Error desconocido";
    const traza = trazaDeError(e);
    await registrarUso({
      cursoId: curso.id,
      leccionId: leccion.id,
      tipo: "estructura",
      ...(e instanceof ErrorJSON
        ? { modelo: e.modelo, tokensEntrada: e.uso.tokensEntrada, tokensSalida: e.uso.tokensSalida }
        : {}),
      ms: Date.now() - t0,
      ok: false,
      error: mensaje,
      intentos: traza,
    });
    return NextResponse.json({ error: mensaje, traza }, { status: 502 });
  }
}
