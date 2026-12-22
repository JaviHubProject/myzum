/**
 * Nombre de la instancia. "Myzum" es marca reservada (ADR 0012): quien aloje la suya pone
 * otro con `VITE_BRAND_NAME` al compilar, sin tocar el código.
 */
const custom: unknown = import.meta.env['VITE_BRAND_NAME'];
export const BRAND = typeof custom === 'string' && custom.trim() ? custom.trim() : 'Myzum';
