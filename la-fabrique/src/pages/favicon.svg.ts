// Favicon généré à partir du même dessin que la mascotte (une seule source).
import type { APIRoute } from 'astro';
import { mascotSvg } from '../lib/mascot';

export const GET: APIRoute = () =>
  new Response(mascotSvg('face', { id: 'favicon', standalone: true }), {
    headers: { 'Content-Type': 'image/svg+xml' },
  });
