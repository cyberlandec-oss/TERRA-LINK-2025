/** Paquetes públicos preparados en el servidor local; nunca consulta un proveedor desde el campo. */
export interface ImageryPackage {
  id: string;
  bounds: [number, number, number, number];
  acquired_at: string;
  source: string;
  license: string;
  resolution_m: number;
  sha256: string;
  image_url: string;
  bytes: number;
  synthetic?: boolean;
  /** Nombre que la administración dio a la zona (zonas preparadas desde la web). */
  name?: string;
}
export interface DownloadedImagery { metadata: ImageryPackage; blob: Blob }
export const FIELD_MAPS_URL = (process.env.NEXT_PUBLIC_MAPS_URL ?? 'http://localhost:8090').replace(/\/$/, '');
const MAX_BYTES = 12 * 1024 * 1024;

function validPackage(value: unknown): value is ImageryPackage {
  if (!value || typeof value !== 'object') return false;
  const p = value as ImageryPackage;
  return /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) && Array.isArray(p.bounds) && p.bounds.length === 4 &&
    p.bounds.every(Number.isFinite) && p.bounds[0] < p.bounds[2] && p.bounds[1] < p.bounds[3] &&
    p.bounds[0] >= -180 && p.bounds[2] <= 180 && p.bounds[1] >= -85 && p.bounds[3] <= 85 &&
    typeof p.acquired_at === 'string' && Number.isFinite(Date.parse(p.acquired_at)) &&
    typeof p.source === 'string' && p.source.length > 0 && typeof p.license === 'string' && p.license.length > 0 &&
    Number.isFinite(p.resolution_m) && p.resolution_m > 0 && /^[0-9a-f]{64}$/.test(p.sha256) &&
    typeof p.image_url === 'string' && /^\/offline\/[a-zA-Z0-9_-]+\.png$/.test(p.image_url) &&
    Number.isSafeInteger(p.bytes) && p.bytes > 0 && p.bytes <= MAX_BYTES;
}

/** Fallo de red hacia el servidor de imágenes: mensaje en español con la salida posible, nunca el texto técnico del navegador. */
const SIN_SERVIDOR_IMAGENES = 'El servidor de imágenes satelitales no responde. Puedes capturar sin fondo y descargar la imagen cuando vuelva a estar disponible.';
async function fetchImagery(url: string, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new Error(SIN_SERVIDOR_IMAGENES);
  }
}

/** Zonas de la organización preparadas desde la web (D-59 §5): catálogo autenticado de la API, no público. */
async function organizationZones(org: { apiBase: string; token: string; organizationId: string }): Promise<ImageryPackage[]> {
  const response = await fetch(`${org.apiBase}/api/v1/organizations/${org.organizationId}/field-imagery/zones`, { headers: { authorization: `Bearer ${org.token}` }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) return [];
  const data = await response.json() as { items?: Array<{ name?: string; status?: string; package?: unknown }> };
  return (data.items ?? []).filter(z => z.status === 'READY' && validPackage(z.package)).slice(0, 100).map(z => ({ ...(z.package as ImageryPackage), name: z.name }));
}

/** Zonas de la organización (si hay sesión) y paquetes publicados a mano en el servidor de mapas. */
export async function listImageryPackages(org?: { apiBase: string; token: string; organizationId: string }): Promise<ImageryPackage[]> {
  const zones = org?.token && org.organizationId ? await organizationZones(org).catch(() => [] as ImageryPackage[]) : [];
  let published: ImageryPackage[] = [];
  try { published = await publishedPackages(); } catch (error) { if (!zones.length) throw error; }
  return [...zones, ...published.filter(p => !zones.some(z => z.id === p.id))];
}

async function publishedPackages(): Promise<ImageryPackage[]> {
  const response = await fetchImagery(`${FIELD_MAPS_URL}/offline/manifest.json`, 15000);
  if (!response.ok) throw new Error('No hay paquetes satelitales publicados en este servidor. Puedes capturar sin fondo.');
  const text = await response.text();
  if (text.length > 256000) throw new Error('El catálogo de imágenes supera el tamaño permitido.');
  const payload = JSON.parse(text) as { packages?: unknown[] };
  if (!Array.isArray(payload.packages) || payload.packages.length > 100 || !payload.packages.every(validPackage)) throw new Error('El catálogo satelital está incompleto o no es válido.');
  return payload.packages;
}

export async function downloadImageryPackage(metadata: ImageryPackage): Promise<DownloadedImagery> {
  if (!validPackage(metadata)) throw new Error('El paquete satelital no es válido.');
  const response = await fetchImagery(`${FIELD_MAPS_URL}${metadata.image_url}`, 60000);
  if (!response.ok || !response.headers.get('content-type')?.includes('image/png')) throw new Error('No se pudo descargar la imagen satelital.');
  const reader = response.body?.getReader();
  if (!reader) throw new Error('El navegador no permite verificar la descarga de imágenes.');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.length;
      if (length > MAX_BYTES || length > metadata.bytes) throw new Error('El tamaño de la imagen no corresponde al paquete.');
      chunks.push(result.value);
    }
  } catch (error) { await reader.cancel(); throw error; }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).map(n => n.toString(16).padStart(2, '0')).join('');
  if (length !== metadata.bytes || hash !== metadata.sha256) throw new Error('Descarga incompleta o alterada. La zona no se marcará como disponible.');
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((value, index) => bytes[index] === value)) throw new Error('El archivo no contiene una imagen PNG válida.');
  return { metadata, blob: new Blob([bytes], { type: 'image/png' }) };
}
