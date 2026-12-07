import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { aplicaEjemplo, filtroHerramienta } from "@/lib/kickoff";
import { verificarLeccion, fuentesEfectivas } from "@/lib/preparacion";
import { buscarFuentes } from "@/lib/busqueda";
import { vistaIntentos, trazaDeError } from "@/lib/trazaIA";
import {
  mensajesCapa,
  validarContenido,
  pedirJSON,
  nombreRecurso,
  tokensCapa,
  ErrorJSON,
} from "@/lib/generacion";
import { registrarUso, topeDiarioExcedido } from "@/lib/costos";
import { calcularAlertas, type Cita } from "@/lib/revision";
import type { RepeaterConfig } from "@/lib/types";

export const dynamic = "force-dynamic";
// Plazo de la IA (AI_PLAZO_TOTAL_MS, 120 s por defecto) más la búsqueda en fuentes y el guardado.
export const maxDuration = 150;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const forzar = body.forzar === true;

  const capa = await prisma.capa.findUnique({
    where: { id },
    include: {
      diapositiva: {
        include: {
          capas: true,
          leccion: {
            include: {
              curso: { include: { fuentes: true } },
              diapositivas: { include: { capas: true } },
            },
          },
        },
      },
    },
  });
  if (!capa) return NextResponse.json({ error: "Capa no encontrada" }, { status: 404 });

  if (capa.estado === "aprobada") {
    return NextResponse.json({ error: "La capa está aprobada y no se sobrescribe" }, { status: 409 });
  }
  if (!forzar && capa.generacion !== "pendiente" && capa.generacion !== "error") {
    return NextResponse.json(
      { error: "Esta capa no está pendiente de generación. Usa regenerar si quieres reemplazar su contenido." },
      { status: 409 }
    );
  }

  const diapositiva = capa.diapositiva;
  const leccion = diapositiva.leccion;
  const curso = leccion.curso;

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
  if (!estado.listo) {
    return NextResponse.json({ error: "La lección ya no cumple los requisitos de generación" }, { status: 400 });
  }

  if (await topeDiarioExcedido(curso.id)) {
    return NextResponse.json(
      { error: "Se alcanzó el tope diario de tokens de este curso (AI_TOPE_TOKENS_DIA)." },
      { status: 429 }
    );
  }

  const t0 = Date.now();
  try {
    const entrada = await prisma.interaccionCatalogo.findUnique({ where: { nombre: capa.interaccion } });
    const definicion = (entrada?.campos ?? []) as unknown as RepeaterConfig[];

    const triggers = await prisma.interaccionCatalogo.findMany({
      where: { tipo: "trigger", ...(filtroHerramienta(curso.herramienta) ?? {}) },
      select: { nombre: true },
    });
    const triggersDisponibles = triggers.map((t) => t.nombre);

    const efectivas = fuentesEfectivas(leccion.fuentesIds, curso.fuentes);
    const consulta = `${leccion.titulo}. ${diapositiva.titulo}. ${capa.brief}`.slice(0, 500);
    const busqueda = await buscarFuentes(curso.id, consulta, 6, efectivas);

    const hermanas = diapositiva.capas
      .filter((c) => c.id !== capa.id)
      .sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
      .map((c) => ({ numero: c.numero, interaccion: c.interaccion, brief: c.brief }));

    const mensajes = mensajesCapa({
      herramienta: curso.herramienta,
      curso,
      leccion: {
        numero: leccion.numero,
        titulo: leccion.titulo,
        objetivo: leccion.objetivo,
        notas: leccion.notas,
        llevaEjemplo: aplicaEjemplo(curso.ejemploIntegrador, leccion.usaEjemplo),
      },
      diapositiva: { numero: diapositiva.numero, titulo: diapositiva.titulo },
      capa: { numero: capa.numero, interaccion: capa.interaccion, brief: capa.brief },
      hermanas,
      guia: entrada?.guia ?? "",
      definicion,
      triggersDisponibles,
      fragmentos: busqueda.resultados,
    });

    const { dato, modelo, uso, ms, intentos } = await pedirJSON(
      mensajes,
      (d) => validarContenido(d, definicion, triggersDisponibles, busqueda.resultados.length),
      { temperatura: 0.4, maxTokens: tokensCapa(definicion) }
    );

    // Nombre del archivo de audio: consecutivo estable dentro de la lección. Se conserva el que
    // ya tenga la capa; si no tiene, toma el siguiente al mayor usado (nunca repite uno existente).
    let parte = capa.parteAudio;
    if (parte === null) {
      const maximo = Math.max(0, ...leccion.diapositivas.flatMap((d) => d.capas.map((c) => c.parteAudio ?? 0)));
      parte = maximo + 1;
    }
    const nombreArchivo = nombreRecurso(curso, "audio", leccion.numero, parte, "wav");

    const citas: Cita[] = dato.fuentes.map((n) => {
      const r = busqueda.resultados[n - 1];
      return { fuenteId: r.fuenteId, titulo: r.titulo, pagina: r.pagina, fragmento: r.texto.slice(0, 300) };
    });
    const textos = [
      dato.explicacion,
      dato.visual,
      dato.audio,
      ...dato.items.flatMap((it) => [...Object.values(it.datos), it.imagenDesc, it.audioTexto]),
    ];
    const contexto = [...busqueda.resultados.map((r) => r.texto), capa.brief, leccion.objetivo, leccion.notas];
    const alertas = calcularAlertas({ textos, citas, contexto });

    // Igual que el editor: orden desde 1 dentro de cada tipo de ítem.
    const contadores = new Map<string, number>();
    const items = dato.items.map((it) => {
      const n = (contadores.get(it.kind) ?? 0) + 1;
      contadores.set(it.kind, n);
      return {
        capaId: capa.id,
        kind: it.kind,
        orden: n,
        datos: it.datos,
        tieneImagen: it.imagenDesc.length > 0,
        imagenDesc: it.imagenDesc,
        tieneAudio: it.audioTexto.length > 0,
        audioTexto: it.audioTexto,
      };
    });

    await prisma.$transaction([
      prisma.item.deleteMany({ where: { capaId: capa.id } }),
      prisma.item.createMany({ data: items }),
      prisma.capa.update({
        where: { id: capa.id },
        data: {
          explicacion: dato.explicacion,
          visual: dato.visual,
          audio: dato.audio,
          duracion: dato.duracion,
          nombreArchivo,
          triggers: dato.triggers,
          generacion: "generada",
          errorGeneracion: "",
          modeloIA: modelo,
          generadaEn: new Date(),
          parteAudio: parte,
          citas: JSON.parse(JSON.stringify(citas)),
          alertas: JSON.parse(JSON.stringify(alertas)),
          revisadaEn: null, // contenido nuevo: requiere nueva revisión
        },
      }),
    ]);

    const traza = vistaIntentos(intentos);
    await registrarUso({
      cursoId: curso.id,
      leccionId: leccion.id,
      capaId: capa.id,
      tipo: "capa",
      modelo,
      tokensEntrada: uso.tokensEntrada,
      tokensSalida: uso.tokensSalida,
      ms,
      ok: true,
      intentos: traza,
    });

    return NextResponse.json({
      ok: true,
      generacion: "generada",
      modelo,
      fragmentos: busqueda.resultados.length,
      numCitas: citas.length,
      numAlertas: alertas.length,
      traza,
    });
  } catch (e) {
    const mensaje = (e instanceof Error ? e.message : "Error desconocido").slice(0, 300);
    const traza = trazaDeError(e);
    await prisma.capa.update({
      where: { id: capa.id },
      data: { generacion: "error", errorGeneracion: mensaje },
    });
    await registrarUso({
      cursoId: curso.id,
      leccionId: leccion.id,
      capaId: capa.id,
      tipo: "capa",
      ...(e instanceof ErrorJSON
        ? { modelo: e.modelo, tokensEntrada: e.uso.tokensEntrada, tokensSalida: e.uso.tokensSalida }
        : {}),
      ms: Date.now() - t0,
      ok: false,
      error: mensaje,
      intentos: traza,
    });
    return NextResponse.json({ error: mensaje, generacion: "error", traza }, { status: 502 });
  }
}
