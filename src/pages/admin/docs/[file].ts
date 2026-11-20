import type { APIRoute } from 'astro';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
export const GET: APIRoute = async ({ params, locals }) => {
  const file = params.file;
  if (!['application.pdf', 'n8n.pdf'].includes(String(file))) return new Response('Document introuvable', { status: 404 });
  if (file === 'n8n.pdf' && locals.user?.role !== 'super_admin') return new Response('Accès réservé au super admin', { status: 403 });
  try {
    const bytes = await readFile(join(process.cwd(), 'docs', file!));
    return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${file}"`, 'Cache-Control': 'no-store' } });
  } catch { return new Response('PDF non généré : exécuter npm run docs après les tests.', { status: 503 }); }
};
