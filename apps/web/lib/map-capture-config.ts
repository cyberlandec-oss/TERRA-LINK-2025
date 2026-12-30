/** Servicio local de mapas (estilo, teselas satelitales Sentinel-2 y referencia OpenStreetMap). Sin dependencias de MapLibre. */
export const MAPS_URL = (process.env.NEXT_PUBLIC_MAPS_URL ?? 'http://localhost:8090').replace(/\/$/, '');
