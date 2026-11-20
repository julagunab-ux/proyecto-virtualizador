import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { IntentoVista } from "@/lib/trazaIA";
import Tabla from "@/components/ui/Tabla";
import { Simbolo } from "@/components/ui/Chip";

export const dynamic = "force-dynamic";

type Registro = {
  ok: boolean;
  tokensEntrada: number;
  tokensSalida: number;
  costoUsd: number | null;
  ms: number;
};

type Fila = { nombre: string } & ReturnType<typeof suma>;

const fmtUsd = (n: number | null) => (n === null ? "sin precio" : `USD ${n.toFixed(4)}`);

function suma(rs: Registro[]) {
  return {
    llamadas: rs.length,
    errores: rs.filter((r) => !r.ok).length,
    tin: rs.reduce((n, r) => n + r.tokensEntrada, 0),
    tout: rs.reduce((n, r) => n + r.tokensSalida, 0),
    // Si ningún registro tiene precio, el total es "sin precio" (no USD 0).
    costo: rs.some((r) => r.costoUsd !== null) ? rs.reduce((n, r) => n + (r.costoUsd ?? 0), 0) : null,
    ms: rs.length ? Math.round(rs.reduce((n, r) => n + r.ms, 0) / rs.length) : 0,
  };
}

function TablaResumen({ filas }: { filas: Fila[] }) {
  return (
    <Tabla encabezados={["", "Llamadas", "Errores", "Tokens entrada", "Tokens salida", "Costo estimado", "ms promedio"]}>
      {filas.map((f) => (
        <tr key={f.nombre}>
          <td className="font-bold">{f.nombre}</td>
          <td>{f.llamadas}</td>
          <td>{f.errores}</td>
          <td>{f.tin}</td>
          <td>{f.tout}</td>
          <td>{fmtUsd(f.costo)}</td>
          <td>{f.ms}</td>
        </tr>
      ))}
    </Tabla>
  );
}

export default async function CostosPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const curso = await prisma.curso.findUnique({
    where: { id },
    select: {
      id: true,
      linea: true,
      nivel: true,
      titulo: true,
      periodo: true,
      lecciones: { orderBy: { numero: "asc" }, select: { id: true, numero: true, titulo: true } },
    },
  });
  if (!curso) notFound();

  const registros = await prisma.registroUso.findMany({ where: { cursoId: id }, orderBy: { creadoEn: "desc" } });

  const sinRespuesta = "(sin respuesta)";
  const modelos = [...new Set(registros.map((r) => r.modelo || sinRespuesta))];
  const porModelo = modelos.map((m) => ({
    nombre: m,
    ...suma(registros.filter((r) => (r.modelo || sinRespuesta) === m)),
  }));
  const porLeccion = curso.lecciones
    .map((l) => ({ nombre: `${l.numero}. ${l.titulo}`, ...suma(registros.filter((r) => r.leccionId === l.id)) }))
    .filter((l) => l.llamadas > 0);

  return (
    <div className="max-w-5xl mx-auto py-16 px-6 space-y-6">
      <Link href={`/cursos/${curso.id}`} className="text-sm text-texto-suave">
        &larr; {curso.linea}_{curso.nivel}_{curso.titulo}_{curso.periodo}
      </Link>

      <div>
        <h1>Uso y costos de IA</h1>
        <p className="text-sm text-texto-suave mt-1">
          El costo es una estimación con los precios de AI_PRECIOS; los modelos sin precio configurado aparecen como
          “sin precio”.
        </p>
      </div>

      {registros.length === 0 ? (
        <p className="text-texto-suave">Aún no hay llamadas a la IA registradas en este curso.</p>
      ) : (
        <>
          <TablaResumen filas={[{ nombre: "Total del curso", ...suma(registros) }]} />

          <h2 className="text-lg">Por modelo</h2>
          <TablaResumen filas={porModelo} />

          <h2 className="text-lg">Por lección</h2>
          <TablaResumen filas={porLeccion} />

          <h2 className="text-lg">Últimas llamadas</h2>
          <Tabla encabezados={["Fecha", "Tipo", "Modelo que respondió", "Tokens", "ms", "Resultado", "Fallos previos"]}>
            {registros.slice(0, 25).map((r) => {
              // Registros anteriores a la observabilidad no tienen traza.
              const fallos = ((r.intentos ?? []) as unknown as IntentoVista[]).filter((t) => !t.ok);
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{r.creadoEn.toLocaleString("es-CO")}</td>
                  <td>{r.tipo}</td>
                  <td className="font-mono break-all">{r.ok ? r.modelo || "—" : "—"}</td>
                  <td>{r.tokensEntrada + r.tokensSalida}</td>
                  <td>{r.ms}</td>
                  <td className={r.ok ? "" : "estado-error"}>
                    <span className="flex items-start gap-2">
                      <Simbolo tipo={r.ok ? "ok" : "falla"} texto={r.ok ? "Correcto" : "Error"} />
                      {r.ok ? "ok" : `error: ${r.error}`}
                    </span>
                  </td>
                  <td>
                    {r.intentos === null ? (
                      "—"
                    ) : fallos.length === 0 ? (
                      "0"
                    ) : (
                      <details>
                        <summary className="font-bold">{fallos.length}</summary>
                        <ul className="mt-1 space-y-1 text-[13px] min-w-[16rem]">
                          {fallos.map((t, i) => (
                            <li key={i}>
                              <span className="font-mono">{t.modelo}</span> · llave {t.llave}: {t.explicacion}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              );
            })}
          </Tabla>
        </>
      )}
    </div>
  );
}
