/* Logotipo oficial de Terra Link (paquete «Logotipo para la plataforma», dic. 2026). Archivos en /public/brand.
   Reglas de uso: SVG, controlar solo la altura (ancho automático), sin filtros, sombras ni recoloreado. */

type Tone = 'claro' | 'oscuro';

const FILE: Record<'cabecera' | 'isotipo' | 'lockup', Record<Tone, string>> = {
  cabecera: { claro: '/brand/terra-link-cabecera.svg', oscuro: '/brand/terra-link-cabecera-blanco.svg' },
  isotipo: { claro: '/brand/terra-link-isotipo.svg', oscuro: '/brand/terra-link-isotipo-blanco.svg' },
  lockup: { claro: '/brand/terra-link-lockup-oficial.svg', oscuro: '/brand/terra-link-lockup-oficial-blanco.svg' },
};

/** `tone` es el fondo donde se coloca: «oscuro» usa la versión blanca. */
export function Logo({ variant, tone, className, alt = '' }: { variant: 'cabecera' | 'isotipo' | 'lockup'; tone: Tone; className?: string; alt?: string }) {
  return <img src={FILE[variant][tone]} alt={alt} className={className} />;
}
