// Vercel enruta un solo segmento por archivo dinámico ([...path] no abarca subcarpetas):
// /api/covadonga/<ruta> llega aquí y lo atiende el mismo servidor.
export { default } from '../[...path].mjs';
