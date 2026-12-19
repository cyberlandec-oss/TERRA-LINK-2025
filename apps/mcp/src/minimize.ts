// A-11 / D-55, decisión 4: los datos personales se MINIMIZAN antes de entregarlos al modelo de IA.
//
// Lo que sale de esta función va al proveedor de IA que use la persona (Anthropic, OpenAI…). Se quita:
//   · identidad de personas: nombres y apellidos, razón social de productores, correos, teléfonos, direcciones,
//     tipo y número de documento, RUC/identificación tributaria, claves cifradas o índices ciegos;
//   · ubicación exacta: geometrías GeoJSON, coordenadas, latitud/longitud, WKT, cajas y centroides;
//   · en texto libre: correos y números largos con forma de cédula, RUC o teléfono.
// Se conservan códigos (productor, parcela, lote, expediente), estados, cantidades, fechas y causas: con ellos se
// organiza lo que hay y lo que falta sin identificar a nadie. Es una defensa ADICIONAL: la API ya limita qué rutas
// alcanza el token (lista cerrada, sin descargas ni geometrías) y qué ve la cuenta.
//
// Límite declarado: un texto que una persona escribió a mano (p. ej. una observación) podría contener un nombre propio;
// no se puede detectar con certeza y por eso no se promete.

export const OMITIDO = '[omitido por privacidad]';
export const GEOMETRIA_OMITIDA = '[geometría omitida por privacidad]';

const CLAVES_PERSONALES = new Set([
  'first_name', 'last_name', 'legal_name', 'full_name', 'display_name', 'given_name', 'family_name', 'surname',
  'email', 'emails', 'phone', 'phone_number', 'mobile', 'telephone', 'address', 'street', 'home_address',
  'document_type', 'document_number', 'identity_number', 'identification', 'identification_number', 'national_id',
  'cedula', 'dni', 'passport', 'tax_id', 'ruc', 'birth_date', 'date_of_birth',
]);

const CLAVES_UBICACION = new Set([
  'geometry', 'geom', 'geojson', 'coordinates', 'coordinate', 'coords', 'latitude', 'longitude', 'lat', 'lon', 'lng',
  'wkt', 'bbox', 'centroid', 'point', 'polygon', 'vertices', 'boundary', 'location_point', 'accuracy_m',
]);

/** Nombres de PERSONAS con sufijo (`producer_name`, `created_by_name`, `assignee_name`…). No toca `organization_name` ni `product_name`. */
const NOMBRE_DE_PERSONA = /^(producer|assignee|actor|reviewer|approver|owner|holder|responsible|technician|user|person|member|requester|recorder|author|contact|signer|farmer)_(full_)?name$|_by_name$/;

const TIPOS_GEOJSON = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection', 'Feature', 'FeatureCollection']);

const CORREO = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 9–13 dígitos seguidos (con + o espacios internos): cédula (10), RUC (13), teléfonos. No toca UUID, decimales ni fechas.
const NUMERO_IDENTIFICADOR = /(?<![\w:-]|\d\.)\+?\d(?:[ ]?\d){8,12}(?![\w:-]|\.\d)/g;

export function esClavePersonal(clave: string): boolean {
  const k = clave.toLowerCase();
  return CLAVES_PERSONALES.has(k) || NOMBRE_DE_PERSONA.test(k) || k.endsWith('_enc') || k.endsWith('_bidx') || k.endsWith('_email') || k.endsWith('_phone');
}

export function esClaveDeUbicacion(clave: string): boolean {
  const k = clave.toLowerCase();
  return CLAVES_UBICACION.has(k) || k.endsWith('_geometry') || k.endsWith('_geojson') || k.endsWith('_coordinates');
}

function esGeoJson(v: Record<string, unknown>): boolean {
  return typeof v.type === 'string' && TIPOS_GEOJSON.has(v.type) && ('coordinates' in v || 'geometry' in v || 'features' in v || 'geometries' in v);
}

export function minimizarTexto(s: string): string {
  return s.replace(CORREO, OMITIDO).replace(NUMERO_IDENTIFICADOR, OMITIDO);
}

/** Copia minimizada (no muta la entrada). Profundidad acotada para no recorrer estructuras patológicas. */
export function minimizar(valor: unknown, profundidad = 0): unknown {
  if (profundidad > 40) return '[estructura demasiado profunda]';
  if (typeof valor === 'string') return minimizarTexto(valor);
  if (Array.isArray(valor)) return valor.map((v) => minimizar(v, profundidad + 1));
  if (valor && typeof valor === 'object') {
    const o = valor as Record<string, unknown>;
    if (esGeoJson(o)) return GEOMETRIA_OMITIDA;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      if (esClavePersonal(k)) { if (v !== null && v !== undefined && v !== '') out[k] = OMITIDO; continue; }
      if (esClaveDeUbicacion(k)) { if (v !== null && v !== undefined) out[k] = GEOMETRIA_OMITIDA; continue; }
      out[k] = minimizar(v, profundidad + 1);
    }
    return out;
  }
  return valor;
}
