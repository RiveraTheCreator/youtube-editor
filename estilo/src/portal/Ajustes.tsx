import React, { useEffect, useState } from "react";
import { copiar, post } from "./datos";

type Estado = {
  openrouter: { llave: boolean; modelo: string; verificado: boolean };
  drive: { client_id: boolean; client_secret: boolean; autorizado: boolean; cuenta: string; verificado: boolean };
  youtube: { autorizado: boolean; canal: string; verificado: boolean }; redireccionesYoutube: string[];
  dominios: { origenes: string[]; redirecciones: string[] };
};
type Modelo = { id: string; nombre: string };

const Palomita = ({ ok, texto }: { ok: boolean; texto?: string }) => <span className={`palomita ${ok ? "ok" : ""}`}>{ok ? "✓" : "○"} {texto}</span>;
function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  return <div className="dominios"><b>{titulo}</b>{items.map((x) => <div key={x}><code>{x}</code><button className="mini" onClick={() => void copiar(x)}>Copiar</button></div>)}</div>;
}

export function Ajustes({ q }: { q: URLSearchParams }) {
  const [e, setE] = useState<Estado | null>(null);
  const [modelos, setModelos] = useState<{ lista: Modelo[]; predeterminado: string | null } | null>(null);
  const [llave, setLlave] = useState(""); const [modelo, setModelo] = useState("");
  const [cid, setCid] = useState(""); const [csec, setCsec] = useState("");
  const [msg, setMsg] = useState<Record<string, string>>({}); const [ocupado, setOcupado] = useState("");
  const aviso = (k: string, v: string) => setMsg((m) => ({ ...m, [k]: v }));
  const cargar = () => fetch("/api/ajustes").then((r) => r.json()).then((x: Estado) => { setE(x); setModelo((m) => m || x.openrouter.modelo); });
  useEffect(() => { void cargar(); fetch("/api/openrouter/modelos").then((r) => r.json()).then((m) => { setModelos(m); setModelo((x) => x || m.predeterminado || ""); }).catch(() => aviso("or", "No pude cargar la lista de modelos (¿sin internet?).")); }, []);
  useEffect(() => { if (q.get("drive_error")) aviso("drive", q.get("drive_error")!); if (q.get("youtube_error")) aviso("youtube", q.get("youtube_error")!); }, [q]);
  if (!e) return <div className="vacio">Cargando…</div>;

  const hacer = async (clave: string, f: () => Promise<unknown>) => { setOcupado(clave); aviso(clave.split(":")[0], ""); try { await f(); } catch (x) { aviso(clave.split(":")[0], (x as Error).message); } setOcupado(""); void cargar(); };

  return (
    <div className="ajustes">
      <section className="panel-tarjeta">
        <h2>OpenRouter <Palomita ok={e.openrouter.verificado} texto={e.openrouter.verificado ? `Verificado · ${e.openrouter.modelo}` : "Sin verificar"} /></h2>
        <p className="nota">Genera los títulos con el marco C.L.I.C.K. Se envía solo texto (transcripción y marco). La llave se guarda en <code>.env</code>, nunca vuelve al navegador.</p>
        <label>API key {e.openrouter.llave && <small className="ok">guardada</small>}
          <input type="password" autoComplete="off" placeholder={e.openrouter.llave ? "•••••••• (pega otra para cambiarla)" : "sk-or-v1-…"} value={llave} onChange={(x) => setLlave(x.target.value)} /></label>
        <label>Modelo {modelos?.predeterminado && <small>predeterminado: {modelos.predeterminado}</small>}
          <input list="modelos" value={modelo} onChange={(x) => setModelo(x.target.value)} placeholder="deepseek/…flash" />
          <datalist id="modelos">{modelos?.lista.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}</datalist></label>
        <div className="fila-acciones">
          <button className="primario" disabled={ocupado === "or:v" || (!llave && !e.openrouter.llave)} onClick={() => void hacer("or:v", async () => {
            await post("/api/ajustes/openrouter", { llave: llave || undefined, modelo: modelo || undefined }); setLlave("");
            const r = await post("/api/openrouter/verificar"); aviso("or", `✓ Funciona con ${r.modelo}`);
          })}>{ocupado === "or:v" ? "Verificando…" : "Guardar y verificar"}</button>
        </div>
        {msg.or && <div className={msg.or.startsWith("✓") ? "aviso ok" : "aviso"}>{msg.or}</div>}
      </section>

      <section className="panel-tarjeta">
        <h2>Google Drive <Palomita ok={e.drive.verificado} texto={e.drive.verificado ? `Verificado · ${e.drive.cuenta}` : e.drive.autorizado ? "Autorizado, falta verificar" : "Sin configurar"} /></h2>
        <p className="nota">En Google Cloud: habilita <b>Google Drive API</b>, crea un ID de cliente OAuth tipo <b>Aplicación web</b> y pega estos valores. En la pantalla de consentimiento publícala «En producción» (con el alcance <code>drive.file</code> no pide verificación y el token no caduca a los 7 días).</p>
        <Lista titulo="Orígenes JavaScript autorizados" items={e.dominios.origenes} />
        <Lista titulo="URI de redirección autorizados" items={e.dominios.redirecciones} />
        <div className="dos-col chico">
          <label>Client ID {e.drive.client_id && <small className="ok">guardado</small>}<input autoComplete="off" value={cid} onChange={(x) => setCid(x.target.value)} placeholder={e.drive.client_id ? "•••• guardado" : "xxxx.apps.googleusercontent.com"} /></label>
          <label>Client Secret {e.drive.client_secret && <small className="ok">guardado</small>}<input type="password" autoComplete="off" value={csec} onChange={(x) => setCsec(x.target.value)} placeholder={e.drive.client_secret ? "•••• guardado" : "GOCSPX-…"} /></label>
        </div>
        <div className="fila-acciones">
          <button disabled={!cid && !csec} onClick={() => void hacer("drive:g", async () => { await post("/api/ajustes/drive", { client_id: cid || undefined, client_secret: csec || undefined }); setCid(""); setCsec(""); aviso("drive", "Guardado. Ahora pulsa Autorizar."); })}>Guardar credenciales</button>
          <button className="primario" disabled={!e.drive.client_id || !e.drive.client_secret} onClick={() => { location.href = "/api/drive/autorizar"; }}>Autorizar con Google</button>
          <button disabled={!e.drive.autorizado || ocupado === "drive:v"} onClick={() => void hacer("drive:v", async () => { const r = await post("/api/drive/verificar"); aviso("drive", `✓ Funciona: subí y borré un archivo de prueba en ${r.cuenta}`); })}>{ocupado === "drive:v" ? "Verificando…" : "Verificar"}</button>
        </div>
        {(msg.drive || q.get("drive") === "autorizado") && <div className={(msg.drive ?? "").startsWith("✓") || (!msg.drive && q.get("drive")) ? "aviso ok" : "aviso"}>{msg.drive || "Autorizado. Pulsa Verificar para la prueba final."}</div>}
      </section>

      <section className="panel-tarjeta">
        <h2>YouTube <Palomita ok={e.youtube.verificado} texto={e.youtube.verificado ? `Verificado · ${e.youtube.canal}` : e.youtube.autorizado ? "Conectado, falta verificar" : "Sin conectar"} /></h2>
        <p className="nota">Para publicar, programar y medir el A/B. Usa el mismo Client ID de Google de arriba, pero con su propio permiso (el de Drive no se toca). En Google Cloud habilita <b>YouTube Data API v3</b> y <b>YouTube Analytics API</b>, y añade esta URI de redirección autorizada. Si la pantalla de consentimiento está en «Prueba», el permiso caduca a los 7 días: tendrás que reconectar.</p>
        <Lista titulo="URI de redirección (YouTube)" items={e.redireccionesYoutube} />
        <div className="fila-acciones">
          <button className="primario" disabled={!e.drive.client_id || !e.drive.client_secret} onClick={() => { location.href = "/api/youtube/autorizar"; }}>Conectar YouTube</button>
          <button disabled={!e.youtube.autorizado || ocupado === "youtube:v"} onClick={() => void hacer("youtube:v", async () => { const r = await post("/api/youtube/verificar"); aviso("youtube", `✓ Conectado al canal ${r.canal} (solo lectura: no subí ni cambié nada)`); })}>{ocupado === "youtube:v" ? "Verificando…" : "Verificar"}</button>
        </div>
        {(msg.youtube || q.get("youtube") === "autorizado") && <div className={(msg.youtube ?? "").startsWith("✓") || (!msg.youtube && q.get("youtube")) ? "aviso ok" : "aviso"}>{msg.youtube || "Conectado. Pulsa Verificar para comprobar el canal."}</div>}
      </section>
    </div>
  );
}
