import Link from "next/link";
import DiagnosticoIA from "@/components/DiagnosticoIA";

export const dynamic = "force-dynamic";

export default function DiagnosticoIAPage() {
  return (
    <div className="max-w-4xl mx-auto py-16 px-6 space-y-4">
      <Link href="/" className="text-sm text-texto-suave">
        &larr; Cursos
      </Link>
      <h1>Diagnóstico de IA</h1>

      {process.env.NODE_ENV === "production" ? (
        <p className="text-texto-suave">No disponible en producción.</p>
      ) : (
        <DiagnosticoIA />
      )}
    </div>
  );
}
