import { roleLabel } from '../session';

// Auditoría 2026-12-28 (M-02): el selector de organización muestra el rol en español, no el código interno.
describe('roleLabel', () => {
  it('traduce los roles del catálogo', () => {
    expect(roleLabel('FIELD_TECHNICIAN')).toBe('Técnico de campo');
    expect(roleLabel('ORG_ADMIN')).toBe('Administrador de organización');
    expect(roleLabel('EUDR_MANAGER')).toBe('Responsable EUDR');
  });
  it('un código desconocido se muestra tal cual, sin inventar un nombre', () => {
    expect(roleLabel('ROL_NUEVO')).toBe('ROL_NUEVO');
  });
});
