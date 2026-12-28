// Configuración regulatoria FICTICIA para la demostración LOCAL de la diligencia completa (2026-12-28).
//
//   node --env-file=.env e2e/review/dd-configuracion-ficticia.mjs [--base http://localhost:4000] [--org "Río Verde"]
//
// Qué hace, y por qué cada pieza es ficticia:
//   1. Perfil jurídico 9.0.0 «FICTICIO · DEMO LOCAL», de alcance COMPLETO, con UNA regla ficticia por materia y una fuente ficticia.
//      El producto no tiene pantalla para publicar perfiles: se publican por migración tras la revisión jurídica competente (P3). Aquí se
//      INSERTA SOLO EN LA BASE LOCAL (nunca como migración, para que no pueda llegar a producción) y se rotula como ficticio en cada campo.
//   2. Revisión jurídica de 9.0.0 registrada por la administración de plataforma con una persona revisora FICTICIA (API real, D-07.5).
//   3. Catálogo de riesgo 9.1.0: copia SIN CAMBIOS de las reglas 1.0.3, nacida vinculada al perfil 9.0.0 (API real de vinculación).
//   4. Configuración de geolocalización 9.0.0 con su fuente y regla técnica ficticias, revisada y declarada aplicable a la organización (API real).
//   5. La administración de la organización ADOPTA perfil, catálogo y configuración (API real, con su rol).
// Nada de esto es un perfil jurídico real, una revisión jurídica real ni una conclusión regulatoria: demuestra la mecánica del producto.
// Idempotente: lo ya hecho se detecta y no se repite. No imprime contraseñas ni tokens (usa la utilidad segura de consulta-api.mjs).
import pg from 'pg';
import { randomUUID, createHash } from 'node:crypto';
import { cuentaDemo } from './consulta-api.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const API = arg('--base', 'http://localhost:4000');
const ORG = arg('--org', 'Río Verde');
const HOY = new Date().toISOString().slice(0, 10);
const PERFIL = '9.0.0'; const CATALOGO = '9.1.0'; const BASE_CATALOGO = '1.0.3'; const GEO = '9.0.0';
const F = 'FICTICIO · DEMO LOCAL';

if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL: ejecuta con --env-file=.env');
if (/prod/i.test(process.env.NODE_ENV ?? '')) throw new Error('Este script es solo para la instalación local.');

const pedir = async (t, m, p, body) => {
  const r = await fetch(API + p, { method: m, headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text(); let b; try { b = JSON.parse(txt); } catch { b = txt; }
  return { s: r.status, b };
};
const login = async (cta) => { const c = cuentaDemo(cta); const r = await fetch(API + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: c.email, password: c.contrasena }) }); if (!r.ok) throw new Error(`login ${cta}: ${r.status}`); return (await r.json()).access_token; };
const paso = (n, msg) => console.log(`${n.padEnd(4)} ${msg}`);
const exige = (r, ok, que) => { if (!ok.includes(r.s)) throw new Error(`${que}: HTTP ${r.s} ${JSON.stringify(r.b).slice(0, 400)}`); return r.b; };

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  // 1) Perfil jurídico ficticio (solo base local).
  const MATERIAS = ['TENURE', 'LAND_USE', 'ENVIRONMENT', 'LABOUR', 'HUMAN_RIGHTS', 'FPIC', 'TAX', 'CUSTOMS', 'ANTICORRUPTION'];
  const NOMBRE = { TENURE: 'tenencia', LAND_USE: 'uso del suelo', ENVIRONMENT: 'ambiente', LABOUR: 'laboral', HUMAN_RIGHTS: 'derechos humanos', FPIC: 'consulta previa', TAX: 'tributario', CUSTOMS: 'aduanas', ANTICORRUPTION: 'anticorrupción' };
  const existe = (await db.query('SELECT 1 FROM legal_profile_versions WHERE version = $1', [PERFIL])).rowCount;
  if (!existe) {
    await db.query('BEGIN');
    await db.query(`INSERT INTO legal_profile_versions (version, jurisdiction, scope, scope_note, covered_matters, pending_matters, technical_status, published_by, reason)
      VALUES ($1, 'EC', 'COMPLETE', $2, $3, ARRAY[]::text[], 'PUBLISHED', $4, $5)`,
    [PERFIL, `${F}. Perfil jurídico FICTICIO para demostrar la diligencia de punta a punta en la instalación local. NO es el perfil de Ecuador ni tiene valor jurídico: el perfil real sigue pendiente de revisión competente (P3).`,
      MATERIAS, 'demostracion-local', 'Demostración local de la cadena completa (datos ficticios)']);
    await db.query(`INSERT INTO legal_profile_sources (version, code, title, authority, publication, publication_date, url, file_sha256, document_obtained, text_contrasted, legal_validity_reviewed, modifications_found, gaps)
      VALUES ($1, 'FUENTE-FICTICIA', $2, 'Autoridad ficticia de demostración', 'Publicación ficticia', $3, 'https://example.test/fuente-ficticia', $4, false, false, false, 'Ninguna (ficticio)', 'Fuente ficticia: no existe.')`,
    [PERFIL, `${F}: fuente normativa ficticia`, HOY, createHash('sha256').update('fuente-ficticia').digest('hex')]);
    for (const m of MATERIAS) {
      await db.query(`INSERT INTO legal_profile_rules (version, code, matter, source_code, article, subject, applicability_condition, evidence_required, product_can_check, needs_legal_review, review_status, gaps)
        VALUES ($1, $2, $3, 'FUENTE-FICTICIA', 'Artículo ficticio', $4, $5, $6, 'La persona responsable registra aplicabilidad, evidencia y resultado.', false, 'REVIEWED', 'Regla ficticia de demostración.')`,
      [PERFIL, `FICT-${m.replace('_', '-')}`, m, `${F}: obligación ficticia de ${NOMBRE[m]}`, `Aplica a toda parcela de origen de cacao (condición ficticia de ${NOMBRE[m]}).`,
        m === 'TENURE' ? 'Documento de tenencia del predio (ficticio).' : `Declaración del productor sobre ${NOMBRE[m]} (ficticia).`]);
    }
    await db.query('COMMIT');
    paso('1', `Perfil jurídico ${PERFIL} COMPLETO y ficticio insertado en la base local (9 materias, 9 reglas).`);
  } else paso('1', `Perfil jurídico ${PERFIL} ya existía.`);

  const sa = await login('superadmin.revision');
  const admin = await login('admin.cooperativa');
  const orgs = exige(await pedir(admin, 'GET', '/api/v1/organizations'), [200], 'organizaciones');
  const org = orgs.find((o) => o.name.includes(ORG));
  if (!org) throw new Error(`No encuentro la organización «${ORG}»`);
  const base = `/api/v1/organizations/${org.id}`;

  // 2) Revisión jurídica ficticia del perfil (plataforma).
  let revision = (await db.query(`SELECT id FROM legal_profile_reviews WHERE version = $1 AND decision = 'REVIEWED' ORDER BY decided_at DESC LIMIT 1`, [PERFIL])).rows[0]?.id;
  if (!revision) {
    revision = exige(await pedir(sa, 'POST', '/api/v1/platform/legal-profile/reviews', { operation_id: randomUUID(), version: PERFIL, decision: 'REVIEWED', reviewer_name: 'Persona revisora FICTICIA (demo local)',
      reviewer_capacity: 'Revisión ficticia de demostración', reviewed_on: HOY, basis: `${F}: fundamento ficticio. No acredita ninguna revisión jurídica real.`,
      supports: [{ kind: 'CITATION', citation: 'Cita ficticia de demostración' }], expected_current_review_id: null }), [201], 'revisión del perfil').review.id;
    paso('2', `Revisión jurídica ficticia del perfil ${PERFIL} registrada por la administración de plataforma.`);
  } else paso('2', 'La revisión del perfil ya existía.');

  // 3) Catálogo de riesgo vinculado al perfil.
  if (!(await db.query('SELECT 1 FROM risk_rule_sets WHERE version = $1', [CATALOGO])).rowCount) {
    exige(await pedir(sa, 'POST', '/api/v1/platform/risk-catalog/profile-links', { operation_id: randomUUID(), base_rule_set_version: BASE_CATALOGO, new_rule_set_version: CATALOGO, profile_version: PERFIL, review_id: revision,
      reason: `${F}: catálogo ${BASE_CATALOGO} sin cambios, vinculado al perfil ficticio ${PERFIL}` }), [201], 'vinculación del catálogo');
    paso('3', `Catálogo de riesgo ${CATALOGO} (= reglas ${BASE_CATALOGO}) vinculado al perfil ${PERFIL}.`);
  } else paso('3', `El catálogo ${CATALOGO} ya existía.`);

  // 4) Configuración de geolocalización ficticia, revisada y aplicable a la organización.
  if (!(await db.query('SELECT 1 FROM geo_requirement_configs WHERE version = $1', [GEO])).rowCount) {
    const fuente = { code: 'GEO-FICTICIA', title: `${F}: criterio ficticio de geolocalización`, citation: 'Artículo ficticio', url: 'https://example.test/geo-ficticia', file_sha256: createHash('sha256').update('geo-ficticia').digest('hex') };
    const regla = { code: 'GEO-TECH', kind: 'GEO_TECH_PROFILE', status: 'ACTIVE', source_code: 'GEO-FICTICIA', article: 'Artículo ficticio', criterion: 'Cada parcela de origen tiene una evaluación vigente del perfil técnico que cumple.' };
    exige(await pedir(sa, 'POST', '/api/v1/platform/geolocation-config/versions', { operation_id: randomUUID(), version: GEO, technical_profile_version: '1.0.0', scope_note: `${F}: configuración ficticia, sin valor jurídico`,
      reason: 'Demostración local de la cadena completa', sources: [fuente], rules: [regla] }), [201], 'configuración de geolocalización');
  }
  if (!(await db.query(`SELECT 1 FROM geo_requirement_config_reviews WHERE version = $1 AND decision = 'REVIEWED'`, [GEO])).rowCount) {
    exige(await pedir(sa, 'POST', '/api/v1/platform/geolocation-config/reviews', { operation_id: randomUUID(), version: GEO, decision: 'REVIEWED', reviewer_name: 'Persona revisora FICTICIA (demo local)',
      reviewer_capacity: 'Revisión ficticia de demostración', reviewed_on: HOY, basis: `${F}: fundamento ficticio. No acredita ninguna revisión real.`,
      supports: [{ kind: 'CONFIG_SOURCE', source_code: 'GEO-FICTICIA' }], applicable_organizations: [org.id], applicability_note: 'Demostración local (ficticia)' }), [201], 'revisión de la configuración');
  }
  paso('4', `Configuración de geolocalización ${GEO} ficticia, revisada y aplicable a ${org.name}.`);

  // 5) Adopciones por la administración de la organización.
  const adopta = async (ruta, cuerpo, tabla, col, valor, que) => {
    const ult = (await db.query(`SELECT decision FROM ${tabla} WHERE organization_id = $1 AND ${col} = $2 ORDER BY decided_at DESC LIMIT 1`, [org.id, valor])).rows[0];
    if (ult?.decision === 'ADOPT') return paso('5', `${que} ya adoptado.`);
    exige(await pedir(admin, 'POST', `${base}/${ruta}`, { operation_id: randomUUID(), decision: 'ADOPT', reason: `${F}: adopción para la demostración local`, ...cuerpo }), [201], `adopción ${que}`);
    paso('5', `${que} adoptado por admin.cooperativa.`);
  };
  await adopta('legal-profile/adoptions', { version: PERFIL }, 'legal_profile_adoptions', 'version', PERFIL, `Perfil jurídico ${PERFIL}`);
  await adopta('risk/rule-sets/adoptions', { rule_set_version: CATALOGO }, 'risk_rule_set_adoptions', 'rule_set_version', CATALOGO, `Catálogo de riesgo ${CATALOGO}`);
  await adopta('geolocation-config/adoptions', { version: GEO }, 'geo_requirement_config_adoptions', 'version', GEO, `Configuración de geolocalización ${GEO}`);
  console.log('\nListo. Todo lo anterior es FICTICIO y solo existe en la base local.');
} finally { await db.end(); }
