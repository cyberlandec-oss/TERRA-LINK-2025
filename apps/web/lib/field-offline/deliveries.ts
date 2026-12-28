// Entregas sin conexión del técnico de campo (D-59, decisión del propietario 2026-12-28).
// Reutiliza la sincronización P0-024 (`devices`, `sync/pull`, `sync/push` con DELIVERY_CREATE): el servidor vuelve a autorizar
// cada entrega (permiso `delivery:create_assigned` y productor asignado HOY) y es idempotente por operation_id.
// Lo capturado queda cifrado con el PIN en IndexedDB. Una entrega declarada no es recepción, pesaje ni inventario.
import { DELIVERY_VAULT_PREFIX, database, decode, derive, encode, readVault, writeVault, fieldDeviceId } from './store';

export interface RefProducer { id: string; producer_code: string; display_name: string | null }
export interface RefProduct { id: string; code: string; name: string; unit: string; status: string }
export interface RefLocation { id: string; code: string; name: string; location_type: string }
export interface RefPlot { id: string; plot_code: string; name: string | null; producer_id: string }
export interface DeliveryReference { producers: RefProducer[]; products: RefProduct[]; locations: RefLocation[]; plots: RefPlot[] }
export interface DeliveryOperation {
  operation_id: string; operation_type: 'DELIVERY_CREATE'; entity_id: string; base_version: null; depends_on: string[];
  captured_at: string; payload: Record<string, unknown>; content_hash: string;
}
export interface DeliveryDraft {
  operation: DeliveryOperation; status: 'PENDING' | 'SYNCED' | 'REJECTED';
  summary: { producer: string; product: string; location: string; quantity_kg: string; date: string };
  message?: string; delivery_code?: string | null; delivery_id?: string;
}
interface DeliverySnapshot { user_id: string; organization_id: string; server_device_id: string; reference: DeliveryReference; reference_at: string; drafts: DeliveryDraft[] }
export interface DeliveryInput { producer_id: string; product_id: string; location_id: string; delivery_date: string; quantity_kg: string; origins: Array<{ plot_id: string; quantity?: string }>; notes?: string }

/** Igual que `operationHash` del servidor (apps/api/src/sync/sync.ts): claves ordenadas, sin indefinidos, depends_on ordenado. */
export const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v as object).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);
export async function operationHash(o: Omit<DeliveryOperation, 'content_hash'>): Promise<string> {
  const text = canonical({ operation_type: o.operation_type, entity_id: o.entity_id, base_version: o.base_version, depends_on: [...o.depends_on].sort(), captured_at: o.captured_at, payload: o.payload });
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))).map((n) => n.toString(16).padStart(2, '0')).join('');
}
/** Cantidad en kg como decimal exacto (texto): hasta 12 enteros y 3 decimales, mayor que cero. Acepta coma decimal. */
export function normalizeKg(value: string): string {
  const text = value.trim().replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,3})?$/.test(text) || /^0+(\.0+)?$/.test(text)) throw new Error('Indica la cantidad en kg, mayor que cero y con hasta 3 decimales (por ejemplo 125,5).');
  return text;
}

export const deliveryAccount = (userId: string, org: string) => `${DELIVERY_VAULT_PREFIX}${userId}:${org}`;
const PIN_RE = /^\d{8,12}$/;
type Fetch = typeof fetch;

/** Datos de referencia con conexión: cuenta, dispositivo registrado y alcance ACTUAL del técnico (productores asignados, parcelas, productos, centros). */
export async function fetchDeliveryReference(apiBase: string, token: string, org: string, f: Fetch = fetch) {
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const json = async (r: Response, fallback: string) => { const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error((data as { error?: { message?: string } }).error?.message ?? fallback); return data; };
  const me = await json(await f(`${apiBase}/api/v1/me`, { headers }), 'Vuelve a iniciar sesión con conexión.') as { id: string };
  const base = `${apiBase}/api/v1/organizations/${org}`;
  const reg = await json(await f(`${base}/devices`, { method: 'POST', headers, body: JSON.stringify({ client_device_id: fieldDeviceId(), platform: 'OTHER', label: 'PWA campo · entregas' }) }), 'No se pudo registrar este teléfono para sincronizar.') as { device: { id: string } };
  const pull = await json(await f(`${base}/sync/pull?device_id=${reg.device.id}`, { headers }), 'No se pudieron descargar tus productores y catálogos.') as {
    changes: Array<{ id: string; plot_code: string; name: string | null; producer_id: string }>; reference: { producers: RefProducer[]; products: RefProduct[]; locations: RefLocation[] } };
  const reference: DeliveryReference = {
    producers: pull.reference.producers, products: pull.reference.products.filter((p) => p.status === 'ACTIVE'), locations: pull.reference.locations,
    plots: pull.changes.map((p) => ({ id: p.id, plot_code: p.plot_code, name: p.name, producer_id: p.producer_id })),
  };
  if (!reference.producers.length) throw new Error('No tienes productores asignados en esta organización. Pide a la administración que te los asigne.');
  if (!reference.products.length || !reference.locations.length) throw new Error('Faltan productos o centros de acopio activos en la organización. Pide a la administración que los configure.');
  return { user_id: me.id, server_device_id: reg.device.id, reference };
}

export class DeliveryOfflineStore {
  private serial: Promise<unknown> = Promise.resolve();
  private constructor(readonly account: string, private readonly key: CryptoKey, private readonly salt: string, private state: DeliverySnapshot, private revision = 0) {}

  static async exists(userId: string, org: string) { return !!(await readVault(deliveryAccount(userId, org))); }
  /** Crea o renueva (con el mismo PIN) el almacén con datos de referencia nuevos. Las entregas guardadas se conservan. */
  static async prepare(org: string, data: { user_id: string; server_device_id: string; reference: DeliveryReference }, pin: string): Promise<DeliveryOfflineStore> {
    if (!PIN_RE.test(pin)) throw new Error('Usa un PIN de 8 a 12 cifras para proteger las entregas guardadas en este teléfono.');
    const account = deliveryAccount(data.user_id, org);
    const fresh = { user_id: data.user_id, organization_id: org, server_device_id: data.server_device_id, reference: data.reference, reference_at: new Date().toISOString() };
    if (await readVault(account)) {
      const current = await DeliveryOfflineStore.unlock(account, pin);
      await current.mutate((next) => Object.assign(next, fresh));
      return current;
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const store = new DeliveryOfflineStore(account, await derive(pin, salt), encode(salt), { ...fresh, drafts: [] });
    await store.persist(store.state);
    return store;
  }
  static async accounts(): Promise<string[]> {
    const db = await database();
    return new Promise((resolve, reject) => { const tx = db.transaction('vaults', 'readonly'); const req = tx.objectStore('vaults').getAllKeys(); req.onsuccess = () => resolve(req.result.map(String).filter((id) => id.startsWith(DELIVERY_VAULT_PREFIX))); req.onerror = () => reject(req.error); tx.oncomplete = () => db.close(); });
  }
  static async unlock(account: string, pin: string): Promise<DeliveryOfflineStore> {
    const vault = await readVault(account); if (!vault) throw new Error('No hay entregas preparadas para esta cuenta en este teléfono.');
    const key = await derive(pin, decode(vault.salt));
    let state: DeliverySnapshot;
    try { state = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(vault.iv), additionalData: new TextEncoder().encode(account) }, key, vault.data))) as DeliverySnapshot; }
    catch { throw new Error('PIN incorrecto o almacenamiento dañado. No se borró ninguna entrega.'); }
    if (deliveryAccount(state.user_id, state.organization_id) !== account) throw new Error('El almacén no corresponde a esta cuenta.');
    return new DeliveryOfflineStore(account, key, vault.salt, state, vault.revision ?? 0);
  }
  private async persist(next: DeliverySnapshot) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(this.account) }, this.key, new TextEncoder().encode(JSON.stringify(next)));
    await writeVault({ id: this.account, salt: this.salt, iv: encode(iv), data, revision: this.revision + 1 }, this.revision); this.revision++;
  }
  private mutate(fn: (next: DeliverySnapshot) => void): Promise<void> {
    const work = this.serial.then(async () => { const next = structuredClone(this.state); fn(next); await this.persist(next); this.state = next; });
    this.serial = work.catch(() => undefined); return work;
  }
  get reference(): DeliveryReference { return structuredClone(this.state.reference); }
  get referenceAt(): string { return this.state.reference_at; }
  get organizationId(): string { return this.state.organization_id; }
  drafts(): DeliveryDraft[] { return structuredClone(this.state.drafts); }

  /** Valida contra los datos de referencia descargados y guarda la operación lista para enviar (con su huella). */
  async saveDelivery(input: DeliveryInput): Promise<string> {
    const ref = this.state.reference;
    const producer = ref.producers.find((p) => p.id === input.producer_id); if (!producer) throw new Error('Selecciona uno de tus productores asignados.');
    const product = ref.products.find((p) => p.id === input.product_id); if (!product) throw new Error('Selecciona el producto entregado.');
    const location = ref.locations.find((l) => l.id === input.location_id); if (!location) throw new Error('Selecciona el centro de acopio de destino.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.delivery_date) || Date.parse(input.delivery_date) > Date.now() + 86400000) throw new Error('Indica una fecha de entrega válida, no futura.');
    const quantity = normalizeKg(input.quantity_kg);
    for (const o of input.origins) {
      const plot = ref.plots.find((p) => p.id === o.plot_id);
      if (!plot || plot.producer_id !== producer.id) throw new Error('Cada parcela de origen debe ser del productor seleccionado.');
      if (o.quantity !== undefined) o.quantity = normalizeKg(o.quantity);
    }
    const notes = input.notes?.trim();
    if (notes && notes.length > 500) throw new Error('Las notas admiten hasta 500 caracteres.');
    const payload: Record<string, unknown> = { producer_id: producer.id, product_id: product.id, location_id: location.id, delivery_date: input.delivery_date, quantity_declared: quantity, unit: 'KG',
      origins: input.origins.map((o) => ({ plot_id: o.plot_id, ...(o.quantity ? { quantity: o.quantity } : {}) })), ...(notes ? { notes } : {}) };
    const body = { operation_id: crypto.randomUUID(), operation_type: 'DELIVERY_CREATE' as const, entity_id: crypto.randomUUID(), base_version: null, depends_on: [] as string[], captured_at: new Date().toISOString(), payload };
    const operation: DeliveryOperation = { ...body, content_hash: await operationHash(body) };
    await this.mutate((next) => { next.drafts.unshift({ operation, status: 'PENDING', summary: { producer: `${producer.producer_code} · ${producer.display_name ?? ''}`.trim(), product: product.name, location: location.name, quantity_kg: quantity, date: input.delivery_date } }); });
    return operation.operation_id;
  }

  /** Envía las pendientes por P0-024. Un fallo de red conserva todo para reintentar; la respuesta perdida se repite sin duplicar (idempotencia). */
  async sync(apiBase: string, token: string, f: Fetch = fetch): Promise<{ accepted: number; rejected: number; pending: number }> {
    if (!token) throw new Error('Inicia sesión con conexión antes de sincronizar. Las entregas guardadas permanecen.');
    const me = await f(`${apiBase}/api/v1/me`, { headers: { authorization: `Bearer ${token}` } });
    if (!me.ok || (await me.json() as { id: string }).id !== this.state.user_id) throw new Error('Vuelve a iniciar sesión con la misma cuenta que preparó las entregas.');
    const pending = this.drafts().filter((d) => d.status === 'PENDING');
    for (let i = 0; i < pending.length; i += 20) {
      const batch = pending.slice(i, i + 20);
      const res = await f(`${apiBase}/api/v1/organizations/${this.state.organization_id}/sync/push`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ device_id: this.state.server_device_id, operations: batch.map((d) => d.operation) }) });
      if (!res.ok) { const data = await res.json().catch(() => ({})) as { error?: { message?: string } }; throw new Error(data.error?.message ?? 'El servidor no aceptó la sincronización. Las entregas se conservan: revisa sesión y permisos.'); }
      const data = await res.json() as { results: Array<{ operation_id: string; status: string; result: { server_id?: string; delivery_code?: string | null } | null; error: { message: string } | null }> };
      await this.mutate((next) => {
        for (const r of data.results) {
          const d = next.drafts.find((x) => x.operation.operation_id === r.operation_id); if (!d) continue;
          if (r.status === 'ACCEPTED' || r.status === 'DUPLICATE') { d.status = 'SYNCED'; d.delivery_id = r.result?.server_id; d.delivery_code = r.result?.delivery_code ?? null; d.message = undefined; }
          else if (r.status === 'TRANSIENT_ERROR' || r.status === 'DEPENDENCY_PENDING') d.message = r.error?.message ?? 'Pendiente de reintento.';
          else { d.status = 'REJECTED'; d.message = r.error?.message ?? 'El servidor rechazó la entrega.'; }
        }
      });
    }
    const after = this.drafts();
    return { accepted: after.filter((d) => d.status === 'SYNCED').length, rejected: after.filter((d) => d.status === 'REJECTED').length, pending: after.filter((d) => d.status === 'PENDING').length };
  }
}
