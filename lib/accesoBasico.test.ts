import { describe, expect, it } from "vitest";
import { leerCredenciales, verificarAcceso } from "./accesoBasico";

const basic = (texto: string) => `Basic ${Buffer.from(texto, "utf8").toString("base64")}`;
const conVariables = { APP_USUARIO: "equipo", APP_CLAVE: "clave:con-dos-puntos", NODE_ENV: "production" };

describe("verificarAcceso", () => {
  it("sin credenciales → 401 con WWW-Authenticate", () => {
    const r = verificarAcceso(null, conVariables);
    expect(r).toMatchObject({ permitido: false, estado: 401 });
    if (!r.permitido) expect(r.cabeceras["WWW-Authenticate"]).toContain('Basic realm="Plataforma de guiones"');
  });

  it.each([
    ["clave incorrecta", basic("equipo:otra")],
    ["usuario incorrecto", basic("otro:clave:con-dos-puntos")],
    ["cabecera mal formada", "Bearer abc"],
    ["sin dos puntos", basic("equipo")],
  ])("%s → 401", (_n, cabecera) => {
    expect(verificarAcceso(cabecera, conVariables)).toMatchObject({ permitido: false, estado: 401 });
  });

  it("credenciales correctas → pasa (la clave puede contener ':')", () => {
    expect(verificarAcceso(basic("equipo:clave:con-dos-puntos"), conVariables)).toEqual({ permitido: true });
  });

  it("producción sin variables → 503 'Acceso no configurado'", () => {
    const r = verificarAcceso(basic("equipo:x"), { NODE_ENV: "production" });
    expect(r).toMatchObject({ permitido: false, estado: 503, mensaje: "Acceso no configurado" });
  });

  it("producción con solo una variable → 503", () => {
    expect(verificarAcceso(null, { APP_USUARIO: "equipo", NODE_ENV: "production" })).toMatchObject({ estado: 503 });
  });

  it("desarrollo sin variables → pasa", () => {
    expect(verificarAcceso(null, { NODE_ENV: "development" })).toEqual({ permitido: true });
  });

  it("desarrollo con variables también exige credenciales", () => {
    expect(verificarAcceso(null, { ...conVariables, NODE_ENV: "development" })).toMatchObject({ estado: 401 });
  });

  it("el mensaje de error nunca incluye la clave", () => {
    const r = verificarAcceso(basic("equipo:mala"), conVariables);
    expect(JSON.stringify(r)).not.toContain(conVariables.APP_CLAVE);
  });
});

describe("leerCredenciales", () => {
  it("acepta el esquema en minúsculas", () => {
    expect(leerCredenciales(basic("a:b").replace("Basic", "basic"))).toEqual({ usuario: "a", clave: "b" });
  });
});
