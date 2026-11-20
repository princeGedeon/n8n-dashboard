import type { APIRoute } from 'astro';
import { loadChange, storeChange, equalValue, listChanges } from '../../../lib/history';
import { canSave } from '../../../lib/permissions';
import { readTable, writeRecords, q } from '../../../lib/n8n';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const locks = new Set<string>();
export const GET: APIRoute = async ({ locals }) => json({ operations: await listChanges(locals.user!.id) });
export const POST: APIRoute = async ({ request, locals }) => {
  const b = await request.json().catch(() => ({}));
  const id = String(b.operationId || '');
  if (locks.has(id)) return json({ error: 'Annulation déjà en cours' }, 409);
  locks.add(id);
  try {
    const c = await loadChange(id);
    const fields = Object.keys(c.before).filter(f => !['Créé par', 'Modifié par', 'Date modification'].includes(f));
    if (c.userId !== locals.user?.id || !canSave(locals.user.role, c.table, c.recordId, fields)) return json({ error: 'Annulation interdite' }, 403);
    if (c.state !== 'done') return json({ error: 'Opération non annulable' }, 409);
    const [current] = await readTable(c.table, `RECORD_ID()=${q(c.recordId)}`);
    if (!current || fields.some(f => !equalValue(current[f], c.after[f]))) return json({ error: 'Les données ont changé depuis : actualisez, sans écraser la nouvelle version.' }, 409);
    const [record] = await writeRecords(c.table, 'PATCH', [{ id: c.recordId, fields: {
      ...Object.fromEntries(fields.map(f => [f, c.before[f]])),
      // Certaines tables (Trajet, Prospects…) n'ont pas les champs d'audit.
      ...('Modifié par' in c.before ? { 'Modifié par': `${locals.user.nom} (annulation)`, 'Date modification': new Date().toISOString() } : {}),
    } }]);
    c.state = 'undone'; await storeChange(c, id);
    return json({ table: c.table, record });
  } catch { return json({ error: 'Annulation indisponible' }, 400); }
  finally { locks.delete(id); }
};
