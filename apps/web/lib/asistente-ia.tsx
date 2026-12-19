'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { API_URL, ApiError, api } from './api';
import { useI18n } from './i18n';
import { Alert, ErrorPanel, Loading, StatusBadge, type Tone } from './ui';

// A-11 / D-55 — Acceso para asistentes de IA (MCP), fase 1: tokens personales de SOLO LECTURA.
// El secreto se muestra una sola vez; la API guarda solo su huella. La autorización la decide la API: este panel
// solo crea, lista y revoca los tokens de la propia cuenta.

interface Token {
  id: string; name: string; token_prefix: string; scope: string; status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  expires_at: string; created_at: string; last_used_at: string | null; revoked_at: string | null;
}
interface Creado extends Token { token: string; token_notice: string }

const ESTADO: Record<Token['status'], { tone: Tone; label: string }> = {
  ACTIVE: { tone: 'valid', label: 'Activo' },
  EXPIRED: { tone: 'neutral', label: 'Vencido' },
  REVOKED: { tone: 'blocked', label: 'Revocado' },
};
const VIGENCIAS = [7, 30, 90] as const;

export const RUTA_CONECTOR = '/RUTA/AL/PROYECTO/TERRA-LINK-2025/apps/mcp/dist/main.js';
/** Extensión de Claude Desktop (`.mcpb`) publicada por este despliegue con `npm run pack:mcpb -w apps/mcp -- --web`. */
export const RUTA_EXTENSION = '/descargas/terra-link.mcpb';

/** Configuración para Claude Desktop / Claude Code: el conector se ejecuta en el equipo de la persona. */
export function configuracionClaude(token: string, apiUrl: string, webUrl: string): string {
  return JSON.stringify({
    mcpServers: {
      'terra-link': {
        command: 'node',
        args: [RUTA_CONECTOR],
        env: { TERRA_LINK_API_URL: apiUrl, TERRA_LINK_WEB_URL: webUrl, TERRA_LINK_TOKEN: token },
      },
    },
  }, null, 2);
}

export function AsistenteIaSection() {
  const { t } = useI18n();
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [errorAccion, setErrorAccion] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [nombre, setNombre] = useState('');
  const [dias, setDias] = useState<number>(30);
  const [creado, setCreado] = useState<Creado | null>(null);
  // La descarga solo se ofrece si este despliegue publicó la extensión (no se muestra un enlace roto).
  const [extension, setExtension] = useState(false);
  useEffect(() => {
    fetch(RUTA_EXTENSION, { method: 'HEAD' }).then((r) => setExtension(r.ok)).catch(() => setExtension(false));
  }, []);

  const cargar = useCallback(async () => {
    setError(null);
    try { setTokens((await api<{ items: Token[] }>('/api/v1/me/access-tokens')).items); } catch (err) { setError(err as ApiError); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErrorAccion(null);
    try {
      const r = await api<Creado>('/api/v1/me/access-tokens', { method: 'POST', body: { name: nombre.trim(), expires_in_days: dias } });
      setCreado(r);
      setNombre(''); // el formulario solo se limpia cuando la operación tuvo efecto
      await cargar();
    } catch (err) { setErrorAccion(err as ApiError); } finally { setBusy(false); }
  }

  async function revocar(id: string) {
    setBusy(true); setErrorAccion(null);
    try {
      await api(`/api/v1/me/access-tokens/${id}/revoke`, { method: 'POST' });
      if (creado?.id === id) setCreado(null);
      await cargar();
    } catch (err) { setErrorAccion(err as ApiError); } finally { setBusy(false); }
  }

  const activos = tokens?.filter((x) => x.status === 'ACTIVE').length ?? 0;
  const webUrl = typeof window === 'undefined' ? '' : window.location.origin;

  return (
    <section className="card" aria-labelledby="cta-ia">
      <h2 id="cta-ia">{t('Acceso para asistentes de IA')}</h2>
      <Alert tone="info" title={t('Qué permite y qué no')}>
        <p>{t('Un token personal conecta tu asistente de IA (Claude Desktop o Claude Code en tu equipo) con Terra Link mediante MCP. Es de solo lectura: el asistente consulta lo mismo que tu cuenta ve aquí, sin modificar datos ni descargar archivos.')}</p>
        <p>{t('Lo que consultes sale hacia el proveedor de IA que uses. Por eso los datos llegan minimizados: códigos en lugar de nombres, sin documentos de identidad, contactos ni geometrías exactas. Revoca el token cuando ya no lo uses.')}</p>
      </Alert>

      {extension && (
        <div className="card" aria-labelledby="cta-ia-extension">
          <h3 id="cta-ia-extension">{t('Extensión para Claude Desktop')}</h3>
          <ol>
            <li>{t('Descarga la extensión y dale doble clic (o arrástrala a Claude Desktop › Configuración › Extensiones).')}</li>
            <li>{t('Pulsa «Instalar» y pega tu token de acceso cuando Claude Desktop lo pida.')}</li>
            <li>{t('Pregunta, por ejemplo: «¿Qué nos falta para que este lote esté listo?».')}</li>
          </ol>
          <div className="actions">
            <a className="button" href={RUTA_EXTENSION} download data-testid="descargar-extension">{t('Descargar extensión (.mcpb)')}</a>
            <a href={`${RUTA_EXTENSION}.sha256`}>{t('Huella SHA-256')}</a>
          </div>
        </div>
      )}

      {errorAccion && <ErrorPanel error={errorAccion} />}

      {creado && (
        <div role="status" className="card" aria-labelledby="cta-ia-creado">
          <h3 id="cta-ia-creado">{t('Token creado: cópialo ahora')}</h3>
          <p>{t('No se volverá a mostrar. Trátalo como una contraseña.')}</p>
          <label htmlFor="cta-ia-token">{t('Token de acceso')}</label>
          <input id="cta-ia-token" data-testid="token-ia" readOnly value={creado.token} onFocus={(e) => e.currentTarget.select()} />
          {extension && <p>{t('Pega este token cuando la extensión de Claude Desktop lo pida. Si prefieres configurarlo a mano, usa el bloque siguiente.')}</p>}
          <label htmlFor="cta-ia-config">{t('Configuración para Claude Desktop')}</label>
          <textarea id="cta-ia-config" readOnly rows={12} value={configuracionClaude(creado.token, API_URL, webUrl)} onFocus={(e) => e.currentTarget.select()} />
          <p className="field-help">{t('Compila el conector una vez (npm run build -w apps/mcp), sustituye la ruta de ejemplo por la de tu copia del proyecto, pega esto en claude_desktop_config.json y reinicia Claude Desktop.')}</p>
          <div className="actions"><button type="button" className="secondary" onClick={() => setCreado(null)}>{t('Ya lo copié')}</button></div>
        </div>
      )}

      <form className="form" onSubmit={crear} aria-label={t('Crear token de acceso')}>
        <div>
          <label htmlFor="cta-ia-nombre">{t('Nombre del token')}</label>
          <input id="cta-ia-nombre" value={nombre} maxLength={80} required onChange={(e) => setNombre(e.target.value)} placeholder={t('p. ej. Claude Desktop – portátil')} />
        </div>
        <div>
          <label htmlFor="cta-ia-vigencia">{t('Vigencia')}</label>
          <select id="cta-ia-vigencia" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            {VIGENCIAS.map((d) => <option key={d} value={d}>{t('{n} días', { n: d })}</option>)}
          </select>
        </div>
        <div className="actions">
          <button type="submit" disabled={busy || !nombre.trim() || (tokens !== null && activos >= 10)}>{t('Crear token de solo lectura')}</button>
          {tokens !== null && activos >= 10 && <span className="field-help" role="status">{t('Tienes 10 tokens activos: revoca alguno para crear otro.')}</span>}
        </div>
      </form>

      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {!tokens && !error && <Loading label={t('Cargando…')} />}
      {tokens && tokens.length === 0 && <p>{t('No tienes tokens de acceso.')}</p>}
      {tokens && tokens.length > 0 && (
        <div className="table-wrap"><table aria-label={t('Tokens de acceso')}>
          <thead><tr>
            <th scope="col">{t('Nombre')}</th><th scope="col">{t('Prefijo')}</th><th scope="col">{t('Estado')}</th>
            <th scope="col">{t('Vence')}</th><th scope="col">{t('Último uso')}</th>
            <th scope="col"><span className="visually-hidden">{t('Acciones')}</span></th>
          </tr></thead>
          <tbody>{tokens.map((x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td><code>{x.token_prefix}…</code></td>
              <td><StatusBadge tone={ESTADO[x.status].tone}>{t(ESTADO[x.status].label)}</StatusBadge></td>
              <td>{new Date(x.expires_at).toLocaleString()}</td>
              <td>{x.last_used_at ? new Date(x.last_used_at).toLocaleString() : t('Nunca')}</td>
              <td>{x.status === 'ACTIVE' && (
                <button type="button" className="secondary inline" disabled={busy} onClick={() => void revocar(x.id)}
                  aria-label={t('Revocar {nombre}', { nombre: x.name })}>{t('Revocar')}</button>
              )}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}

// A-11 fase 2 / D-56 — Aplicaciones conectadas por OAuth (conector MCP remoto: Claude.ai, ChatGPT).
// La persona autoriza cada aplicación en /autorizar con su sesión; aquí ve las suyas y las revoca. Mismo alcance de solo lectura.
interface AppConectada {
  id: string; client_name: string; redirect_origin: string; scope: string; status: 'ACTIVE' | 'REVOKED';
  created_at: string; last_used_at: string | null; revoked_at: string | null; revoked_reason: 'USER' | 'CLIENT' | 'REUSE_DETECTED' | null;
}
const MOTIVO: Record<NonNullable<AppConectada['revoked_reason']>, string> = {
  USER: 'Revocada por ti', CLIENT: 'Desconectada desde la aplicación', REUSE_DETECTED: 'Revocada por seguridad (credencial reutilizada)',
};

export function AplicacionesConectadasSection() {
  const { t } = useI18n();
  const [datos, setDatos] = useState<{ enabled: boolean; items: AppConectada[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [errorAccion, setErrorAccion] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    setError(null);
    try { setDatos(await api<{ enabled: boolean; items: AppConectada[] }>('/api/v1/me/connected-apps')); } catch (err) { setError(err as ApiError); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);

  async function revocar(id: string) {
    setBusy(true); setErrorAccion(null);
    try { await api(`/api/v1/me/connected-apps/${id}/revoke`, { method: 'POST' }); await cargar(); }
    catch (err) { setErrorAccion(err as ApiError); } finally { setBusy(false); }
  }

  return (
    <section className="card" aria-labelledby="cta-apps">
      <h2 id="cta-apps">{t('Aplicaciones conectadas')}</h2>
      <p>{t('Asistentes de IA en la web (Claude.ai, ChatGPT) que autorizaste para consultar Terra Link en tu nombre, con el mismo acceso de solo lectura. Revoca una aplicación para cortar su acceso al instante.')}</p>
      {datos && !datos.enabled && <Alert tone="info" title={t('Conexión remota no habilitada')}><p>{t('Este Terra Link no tiene habilitada la conexión de asistentes por la web. Puedes usar un token personal con Claude Desktop.')}</p></Alert>}
      {errorAccion && <ErrorPanel error={errorAccion} />}
      {error && <ErrorPanel error={error} onRetry={cargar} />}
      {!datos && !error && <Loading label={t('Cargando…')} />}
      {datos && datos.items.length === 0 && <p>{t('No has conectado ninguna aplicación.')}</p>}
      {datos && datos.items.length > 0 && (
        <div className="table-wrap"><table aria-label={t('Aplicaciones conectadas')}>
          <thead><tr>
            <th scope="col">{t('Aplicación')}</th><th scope="col">{t('Destino')}</th><th scope="col">{t('Estado')}</th>
            <th scope="col">{t('Autorizada')}</th><th scope="col">{t('Último uso')}</th>
            <th scope="col"><span className="visually-hidden">{t('Acciones')}</span></th>
          </tr></thead>
          <tbody>{datos.items.map((x) => (
            <tr key={x.id}>
              <td>{x.client_name}</td>
              <td><code>{x.redirect_origin}</code></td>
              <td>
                <StatusBadge tone={x.status === 'ACTIVE' ? 'valid' : 'blocked'}>{x.status === 'ACTIVE' ? t('Activa') : t('Revocada')}</StatusBadge>
                {x.revoked_reason && <span className="field-help"> {t(MOTIVO[x.revoked_reason])}</span>}
              </td>
              <td>{new Date(x.created_at).toLocaleString()}</td>
              <td>{x.last_used_at ? new Date(x.last_used_at).toLocaleString() : t('Nunca')}</td>
              <td>{x.status === 'ACTIVE' && (
                <button type="button" className="secondary inline" disabled={busy} onClick={() => void revocar(x.id)}
                  aria-label={t('Revocar {nombre}', { nombre: x.client_name })}>{t('Revocar')}</button>
              )}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}
