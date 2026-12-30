// SAT-08 F3 · registra productos y teselas de ráster abierto ya DESCARGADAS (no descarga nada).
//   node e2e/review/sat08-f3-registrar-teselas.mjs <carpeta con hansen/ y jrc/> [--base http://localhost:4000]
// Calcula SHA-256 y tamaño del archivo exacto; la envolvente la lee del propio archivo (GDAL en el contenedor del analizador, sin red).
// La cuenta superadmin sale de CREDENCIALES.csv vía cuentaDemo(): la clave se usa pero nunca se imprime.
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { cuentaDemo } from './consulta-api.mjs';

const dir = resolve(process.argv[2] ?? '.');
const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:4000';

const PRODUCTOS = [
  { sub: 'hansen', dataset_key: 'HANSEN_GFC', dataset_name: 'Hansen/UMD/Google/USGS/NASA Global Forest Change', product_version: 'GFC-2024-v1.12', layer: 'lossyear',
    value_encoding: { '0': 'sin pérdida de cobertura arbórea', '1..24': 'año de pérdida 2001..2024 (año = 2000 + valor)' },
    period_start: '2001-01-01', period_end: '2024-12-31', resolution_m: 30, source_url: 'https://storage.googleapis.com/earthenginepartners-hansen/GFC-2024-v1.12/download.html',
    license: 'Creative Commons Attribution 4.0 International (CC BY 4.0), según la ficha de descarga', attribution: 'Hansen, M. C., P. V. Potapov, R. Moore, M. Hancher, S. A. Turubanova, A. Tyukavina, et al. High-Resolution Global Maps of 21st-Century Forest Cover Change. Science 342 (15 November): 850–53. Datos: University of Maryland, Google, USGS y NASA.',
    source_note: 'Teselas lossyear 10°x10° GFC-2024-v1.12 descargadas de la página oficial de Hansen; licencia y valores leídos de su ficha de descarga. La pérdida es de cobertura arbórea, no equivale a deforestación.' },
  { sub: 'jrc', dataset_key: 'JRC_GFC2020', dataset_name: 'JRC Global Forest Cover 2020 (EC JRC)', product_version: 'V4', layer: 'forest2020',
    value_encoding: { '1': 'bosque 2020 según la ficha JRC; los demás valores no se interpretan aquí' },
    period_start: '2020-01-01', period_end: '2020-12-31', resolution_m: 10, source_url: 'https://forobs.jrc.ec.europa.eu/GFC',
    license: 'Datos libres de costo y sin restricción de uso, según la ficha JRC (Reglamento Copernicus); cita obligatoria', attribution: 'Bourgoin, C., Achard, F., Beuchle, R., Carboni, S., Carreiras, J., Marinelli, D., Rotllan-Puig, X., Simonetti, D., Colditz, R. (2026): Global map of forest cover 2020 - version 4. European Commission, Joint Research Centre. doi:10.2905/JRC.3KATEH8',
    source_note: 'Teselas V4 del repositorio oficial jeodpp.jrc.ec.europa.eu (GFC2020/LATEST/tiles); licencia y cita leídas de la ficha forobs.jrc.ec.europa.eu/GFC. No es una definición legal de bosque ni prueba de cumplimiento.' },
];

const sha = (f) => new Promise((ok, no) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });
const gdal = (sub, file) => JSON.parse(execFileSync('docker', ['run', '--rm', '--network', 'none', '-v', `${dir}:/src:ro`, '--entrypoint', '/usr/bin/python3', 'terra-link-raster-analyzer:local', '-I', '-c',
  `import sys,json;from osgeo import gdal,osr;d=gdal.Open(sys.argv[1]);g=d.GetGeoTransform();b=d.GetRasterBand(1);s=osr.SpatialReference(wkt=d.GetProjection());print(json.dumps({'x0':g[0],'y0':g[3],'x1':g[0]+g[1]*d.RasterXSize,'y1':g[3]+g[5]*d.RasterYSize,'px':g[1],'nodata':b.GetNoDataValue(),'epsg':s.GetAuthorityCode(None),'bands':d.RasterCount}))`, `/src/${sub}/${file}`], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }));

const fila = cuentaDemo('superadmin.revision');
const lg = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: fila.email, password: fila.contrasena }) });
if (!lg.ok) throw new Error(`login ${lg.status}`);
const token = (await lg.json()).access_token;
const post = async (ruta, cuerpo) => { const r = await fetch(`${base}/api/v1${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(cuerpo) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${ruta} ${r.status} ${j.code ?? ''}`); return j; };

for (const p of PRODUCTOS) {
  const { sub, ...dto } = p;
  const prod = await post('/platform/satellite/raster-products', { operation_id: randomUUID(), ...dto });
  const productId = prod.product.id;
  console.log(`${p.dataset_key} ${p.layer} → producto ${productId}${prod.replayed ? ' (ya existía)' : ''}`);
  for (const f of readdirSync(join(dir, sub)).filter((n) => n.endsWith('.tif')).sort()) {
    const info = gdal(sub, f);
    if (info.bands !== 1 || info.epsg !== '4326') throw new Error(`${f}: se esperaba 1 banda en EPSG:4326`);
    const [x0, x1] = [Math.min(info.x0, info.x1), Math.max(info.x0, info.x1)], [y0, y1] = [Math.min(info.y0, info.y1), Math.max(info.y0, info.y1)];
    const tile_key = f.replace(/\.tif$/, '').replace(/^.*?(?:lossyear_|V4_)/, '');
    const t = await post('/platform/satellite/raster-tiles', { operation_id: randomUUID(), product_id: productId, tile_key,
      bounds_geojson: { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] }, crs: 'EPSG:4326', ...(info.nodata === null ? {} : { nodata: info.nodata }),
      file_sha256: await sha(join(dir, sub, f)), size_bytes: statSync(join(dir, sub, f)).size, storage_ref: `${sub}/${f}` });
    console.log(`  ${tile_key}: [${x0},${y0}]–[${x1},${y1}] ${info.px}° ${t.replayed ? '(ya existía)' : 'registrada'}`);
  }
}
