import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { describeDb, setupHarness, PASSWORD } from './helpers';
import { listaLegalDeOrganizacion, perfilDeOrganizacion } from '../src/legal/legal-profile';

// D-58 §3 (A2): lista de verificación legal configurable por la organización.
// Demuestra: plantillas orientativas; borrador editable con concurrencia; publicación inmutable y adopción; que la lista propia rige las
// evaluaciones por parcela sin sustituir al perfil de plataforma (referencia del catálogo de riesgo); permisos y aislamiento por organización.

describeDb('D-58 lista de verificación legal propia', () => {
  let h: Awaited<ReturnType<typeof setupHarness>>;
  let orgA = ''; let orgB = ''; let parcelaA = '';
  const SUPER = 'lista-super@test.local'; const ADMIN_A = 'lista-admin-a@test.local'; const ADMIN_B = 'lista-admin-b@test.local';
  const EUDR = 'lista-eudr-a@test.local';
  const http = () => h.http();
  const as = (e: string) => h.as(e);
  const base = (o: string) => `/api/v1/organizations/${o}`;
  let borrador = ''; let version = '';

  beforeAll(async () => {
    h = await setupHarness();
    await h.user(SUPER, 'SUPER_ADMIN'); await h.user(ADMIN_A); await h.user(ADMIN_B);
    const mk = async (n: string, admin: string) => (await http().post('/api/v1/organizations').set(as(SUPER))
      .send({ name: n, organization_type: 'COOPERATIVE', country: 'EC', initial_admin_email: admin }).expect(201)).body.id as string;
    orgA = await mk('Coop Lista A', ADMIN_A); orgB = await mk('Coop Lista B', ADMIN_B);
    const inv = await http().post(`${base(orgA)}/invitations`).set(as(ADMIN_A)).send({ email: EUDR, role_code: 'EUDR_MANAGER' }).expect(201);
    await http().post('/api/v1/invitations/accept').send({ token: inv.body.token, first_name: 'Persona', last_name: 'eudr', password: PASSWORD }).expect(200);
    await h.login(EUDR);
    const p = await http().post(`${base(orgA)}/producers`).set(as(ADMIN_A)).send({ producer_code: `LL-${randomUUID().slice(0, 6)}`, legal_name: 'Finca Lista' }).expect(201);
    parcelaA = (await http().post(`${base(orgA)}/plots`).set(as(ADMIN_A)).send({ producer_id: p.body.id, plot_code: `LL-${randomUUID().slice(0, 6)}`, crop: 'Cacao' }).expect(201)).body.id;
    // El perfil de plataforma adoptado antes: es la referencia del catálogo de riesgo y no debe cambiar.
    await http().post(`${base(orgA)}/legal-profile/adoptions`).set(as(ADMIN_A)).send({ operation_id: randomUUID(), version: '0.1.0', decision: 'ADOPT', reason: 'Perfil de plataforma de partida' }).expect(201);
  });
  afterAll(async () => h?.close());

  it('plantillas orientativas para Ecuador, con su aviso; quien no administra no crea listas', async () => {
    const t = (await http().get(`${base(orgA)}/legal-checklists/templates`).set(as(EUDR)).expect(200)).body;
    expect(t.notice).toMatch(/ORIENTATIVA/);
    expect(t.templates.map((x: { code: string }) => x.code)).toEqual(['EC-CACAO-PARCELA', 'EC-MINIMA']);
    expect((await http().post(`${base(orgA)}/legal-checklists`).set(as(EUDR)).send({ operation_id: randomUUID(), title: 'No permitida', template_code: 'EC-MINIMA' })).status).toBe(403);
  });

  it('borrador desde plantilla: idempotente, editable con concurrencia y sin códigos repetidos', async () => {
    const op = randomUUID();
    const c = (await http().post(`${base(orgA)}/legal-checklists`).set(as(ADMIN_A)).send({ operation_id: op, title: 'Lista Coop A', template_code: 'EC-CACAO-PARCELA' }).expect(201)).body;
    expect(c.replayed).toBe(false);
    borrador = c.draft.id;
    expect(c.draft.items).toHaveLength(7);
    expect(c.draft.orientative_template).toBe(true);
    expect((await http().post(`${base(orgA)}/legal-checklists`).set(as(ADMIN_A)).send({ operation_id: op, title: 'Lista Coop A', template_code: 'EC-CACAO-PARCELA' }).expect(201)).body.replayed).toBe(true);

    const items = c.draft.items.filter((i: { code: string }) => i.code !== 'TRIBUTARIO');
    items.push({ code: 'REGISTRO-ORG', matter: 'CUSTOMS', subject: 'Organización exportadora', applicability_condition: 'Siempre que la organización exporte.', evidence_required: 'Registro de exportador vigente.', reference: 'Referencia interna de la cooperativa' });
    const e = (await http().put(`${base(orgA)}/legal-checklists/${borrador}`).set(as(ADMIN_A))
      .send({ expected_revision: 1, title: 'Lista Coop A', scope_note: 'Cubre lo que la cooperativa exige a sus parcelas de cacao.', items }).expect(200)).body;
    expect(e.revision).toBe(2);
    expect(e.items.map((i: { code: string }) => i.code)).toContain('REGISTRO-ORG');
    expect((await http().put(`${base(orgA)}/legal-checklists/${borrador}`).set(as(ADMIN_A))
      .send({ expected_revision: 1, title: 'Otra', scope_note: 'Edición con versión vieja del borrador.', items }).expect(409)).body.error.code).toBe('VERSION_CONFLICT');
    expect((await http().put(`${base(orgA)}/legal-checklists/${borrador}`).set(as(ADMIN_A))
      .send({ expected_revision: 2, title: 'Lista Coop A', scope_note: 'Con un código repetido en la lista.', items: [...items, items[0]] }).expect(422)).body.error.code).toBe('CHECKLIST_DUPLICATE_CODE');
    // Otra organización no ve el borrador.
    expect((await http().get(`${base(orgB)}/legal-checklists/${borrador}`).set(as(ADMIN_B))).status).toBe(404);
  });

  it('publicar: versión inmutable ORG-…, adoptada; el borrador ya no se edita', async () => {
    expect((await http().post(`${base(orgA)}/legal-checklists/${borrador}/publish`).set(as(ADMIN_A))
      .send({ operation_id: randomUUID(), expected_revision: 2, scope: 'COMPLETE', pending_matters: ['TAX'], reason: 'Incoherente', adopt: true }).expect(422)).body.error.code).toBe('CHECKLIST_SCOPE_INCOHERENT');
    const op = randomUUID();
    const p = (await http().post(`${base(orgA)}/legal-checklists/${borrador}/publish`).set(as(ADMIN_A))
      .send({ operation_id: op, expected_revision: 2, scope: 'COMPLETE', reason: 'Revisada por la gerencia de la cooperativa', adopt: true }).expect(201)).body;
    version = p.version;
    expect(version).toBe(`ORG-${orgA.replace(/-/g, '')}-1`);
    expect(p.status).toBe('PUBLISHED');
    // Repetir la misma publicación no crea otra versión.
    expect((await http().post(`${base(orgA)}/legal-checklists/${borrador}/publish`).set(as(ADMIN_A))
      .send({ operation_id: op, expected_revision: 2, scope: 'COMPLETE', reason: 'Revisada por la gerencia de la cooperativa', adopt: true }).expect(201)).body.replayed).toBe(true);
    expect(await h.db.selectFrom('legal_profile_versions').select('version').where('organization_id', '=', orgA).execute()).toHaveLength(1);
    await expect(sql`UPDATE legal_profile_versions SET title = 'cambiada' WHERE version = ${version}`.execute(h.db)).rejects.toThrow(/append-only/);
    expect((await http().put(`${base(orgA)}/legal-checklists/${borrador}`).set(as(ADMIN_A))
      .send({ expected_revision: 3, title: 'Lista Coop A', scope_note: 'Intento de editar una lista publicada.', items: [{ code: 'X-1', matter: 'TAX', subject: 'Productor', applicability_condition: 'Siempre.', evidence_required: 'Algo.', reference: null }] }).expect(409)).body.error.code).toBe('CHECKLIST_NOT_OPEN');

    const l = (await http().get(`${base(orgA)}/legal-checklists`).set(as(EUDR)).expect(200)).body;
    expect(l.can_manage).toBe(false);
    expect(l.adopted).toMatchObject({ version, title: 'Lista Coop A', scope: 'COMPLETE' });
    expect(l.published[0].items).toHaveLength(7);
    expect(l.published[0].orientative_template).toBe(true);
  });

  it('la lista propia rige la legalidad; el perfil de plataforma sigue siendo la referencia del catálogo de riesgo', async () => {
    const lista = await listaLegalDeOrganizacion(h.db as never, orgA);
    expect(lista).toMatchObject({ version, owner: 'ORGANIZATION', legal_review_status: 'CLIENT_REVIEWED', scope: 'COMPLETE', title: 'Lista Coop A' });
    expect((await perfilDeOrganizacion(h.db as never, orgA))?.version).toBe('0.1.0');
    // El catálogo de plataforma no muestra listas de organizaciones.
    const cat = (await http().get(`${base(orgA)}/legal-profile/catalog`).set(as(ADMIN_A)).expect(200)).body;
    expect(cat.versions.every((v: { version: string }) => !v.version.startsWith('ORG-'))).toBe(true);
    expect(cat.legal_list).toMatchObject({ version });
    // La evaluación de una parcela usa los puntos de la lista propia.
    const ev = (await http().post(`${base(orgA)}/legal-assessments`).set(as(EUDR)).send({ operation_id: randomUUID(), plot_id: parcelaA }).expect(201)).body;
    expect(ev.profile).toMatchObject({ version, legal_review_status: 'CLIENT_REVIEWED', owner: 'ORGANIZATION' });
    expect(ev.items.map((i: { rule_code: string }) => i.rule_code)).toContain('REGISTRO-ORG');
    expect(ev.summary.why).toMatch(/no acredita cumplimiento legal/);
    // Retirarla devuelve la legalidad al perfil de plataforma.
    await http().post(`${base(orgA)}/legal-profile/adoptions`).set(as(ADMIN_A)).send({ operation_id: randomUUID(), version, decision: 'WITHDRAW', reason: 'Prueba de retirada' }).expect(201);
    expect((await listaLegalDeOrganizacion(h.db as never, orgA))?.version).toBe('0.1.0');
    await http().post(`${base(orgA)}/legal-profile/adoptions`).set(as(ADMIN_A)).send({ operation_id: randomUUID(), version, decision: 'ADOPT', reason: 'Se vuelve a adoptar' }).expect(201);
  });

  it('otra organización no adopta la lista ajena; una versión nueva parte de la publicada', async () => {
    expect((await http().post(`${base(orgB)}/legal-profile/adoptions`).set(as(ADMIN_B)).send({ operation_id: randomUUID(), version, decision: 'ADOPT', reason: 'Lista ajena' }).expect(422)).body.error.code).toBe('LEGAL_PROFILE_UNKNOWN');
    expect((await http().post(`${base(orgB)}/legal-checklists`).set(as(ADMIN_B)).send({ operation_id: randomUUID(), title: 'Copia', from_version: version }).expect(422)).body.error.code).toBe('CHECKLIST_VERSION_UNKNOWN');
    const n = (await http().post(`${base(orgA)}/legal-checklists`).set(as(ADMIN_A)).send({ operation_id: randomUUID(), title: 'Lista Coop A v2', from_version: version }).expect(201)).body.draft;
    expect(n.based_on_version).toBe(version);
    expect(n.items).toHaveLength(7);
    const p = (await http().post(`${base(orgA)}/legal-checklists/${n.id}/publish`).set(as(ADMIN_A))
      .send({ operation_id: randomUUID(), expected_revision: 1, scope: 'PARTIAL', pending_matters: ['TAX'], reason: 'Segunda versión, sin tributario', adopt: false }).expect(201)).body;
    expect(p.version).toBe(`ORG-${orgA.replace(/-/g, '')}-2`);
    expect((await listaLegalDeOrganizacion(h.db as never, orgA))?.version).toBe(version); // no se adoptó: sigue la anterior
    const audit = await sql<{ n: string }>`SELECT count(*)::text AS n FROM audit_logs WHERE organization_id = ${orgA} AND action = 'legal_checklist.publish'`.execute(h.db);
    expect(Number(audit.rows[0].n)).toBe(2);
  });
});
