import { describe, expect, it } from 'vitest';
import { GEOMETRIA_OMITIDA, OMITIDO, minimizar, minimizarTexto } from './minimize.js';

describe('minimización de datos personales (D-55, decisión 4)', () => {
  it('quita identidad de personas y conserva códigos, estados y cantidades', () => {
    const entrada = {
      producer_code: 'PR-0001', first_name: 'María', last_name: 'Quispe', legal_name: 'Finca Quispe',
      document_number: '1712345678', phone: '+593 99 123 4567', email: 'maria@example.com', address: 'Km 5 vía Quevedo',
      tax_id: '1712345678001', document_number_enc: 'xx', document_number_bidx: 'yy',
      producer_name: 'María Quispe', created_by_name: 'Técnico Uno',
      status: 'ACTIVE', quantity: { value: '1250.500', unit: 'kg' }, organization_name: 'Asociación A', product_name: 'Cacao en baba',
    };
    const salida = minimizar(entrada) as Record<string, unknown>;
    for (const k of ['first_name', 'last_name', 'legal_name', 'document_number', 'phone', 'email', 'address', 'tax_id', 'document_number_enc', 'document_number_bidx', 'producer_name', 'created_by_name']) {
      expect([k, salida[k]]).toEqual([k, OMITIDO]);
    }
    expect(salida.producer_code).toBe('PR-0001');
    expect(salida.status).toBe('ACTIVE');
    expect(salida.quantity).toEqual({ value: '1250.500', unit: 'kg' });
    expect(salida.organization_name).toBe('Asociación A');
    expect(salida.product_name).toBe('Cacao en baba');
    expect(JSON.stringify(salida)).not.toMatch(/María|Quispe|1712345678|maria@|4567|Quevedo/);
  });

  it('quita geometrías GeoJSON y coordenadas a cualquier profundidad', () => {
    const entrada = {
      plots: [{ plot_code: 'P-1', geometry: { type: 'Polygon', coordinates: [[[-79.5, -1.2], [-79.4, -1.2], [-79.4, -1.1], [-79.5, -1.2]]] }, area_calculated_ha: '2.31' }],
      punto: { type: 'Point', coordinates: [-79.45, -1.15] },
      feature: { type: 'Feature', geometry: null, properties: {} },
      muestra: { latitude: -1.15, longitude: -79.45, accuracy_m: 4 },
      geometry_status: 'GEOMETRY_RECORDED', geometry_type: 'Polygon',
    };
    const salida = minimizar(entrada) as { plots: Array<Record<string, unknown>>; [k: string]: unknown };
    expect(salida.plots[0].geometry).toBe(GEOMETRIA_OMITIDA);
    expect(salida.plots[0].area_calculated_ha).toBe('2.31');
    expect(salida.punto).toBe(GEOMETRIA_OMITIDA);
    expect(salida.feature).toBe(GEOMETRIA_OMITIDA);
    expect(salida.muestra).toEqual({ latitude: GEOMETRIA_OMITIDA, longitude: GEOMETRIA_OMITIDA, accuracy_m: GEOMETRIA_OMITIDA });
    // Estado y tipo de geometría sí se conservan: dicen QUÉ falta sin decir DÓNDE está.
    expect(salida.geometry_status).toBe('GEOMETRY_RECORDED');
    expect(salida.geometry_type).toBe('Polygon');
    expect(JSON.stringify(salida)).not.toMatch(/-79\.|-1\.1|-1\.2/);
  });

  it('en texto libre enmascara correos y números con forma de cédula, RUC o teléfono, sin tocar UUID, fechas ni decimales', () => {
    const texto = 'Contactar a juan.perez@correo.ec o al 0991234567; cédula 1712345678, RUC 1712345678001. '
      + 'Lote 7f1c2a9e-1b2c-4d3e-8f90-123456789012, fecha 2026-12-19, peso 1250.500 kg, año 2020, código CAD-1027213440.';
    const s = minimizarTexto(texto);
    expect(s).not.toMatch(/juan\.perez|0991234567|1712345678/);
    expect(s).toContain('7f1c2a9e-1b2c-4d3e-8f90-123456789012');
    expect(s).toContain('2026-12-19');
    expect(s).toContain('1250.500 kg');
    expect(s).toContain('año 2020');
    expect(s).toContain('CAD-1027213440');
  });

  it('no muta la entrada y respeta valores nulos', () => {
    const entrada = { first_name: null, geometry: null, nested: { email: 'a@b.co' } };
    const copia = JSON.parse(JSON.stringify(entrada));
    const salida = minimizar(entrada) as Record<string, unknown>;
    expect(entrada).toEqual(copia);
    expect('first_name' in salida).toBe(false);
    expect('geometry' in salida).toBe(false);
    expect(salida.nested).toEqual({ email: OMITIDO });
  });
});
