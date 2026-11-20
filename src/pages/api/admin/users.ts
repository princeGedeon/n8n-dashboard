import type { APIRoute } from 'astro';
import { readTable, writeRecords } from '../../../lib/n8n';
import { hashPassword } from '../../../lib/session';
import { ROLES, roleOf } from '../../../lib/permissions';
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const LEGACY = ['super_admin', 'admin', 'staff'];
const safe = (u: Record<string, unknown>) => ({ id: u.id, Nom: u.Nom, Email: u.Email, 'Rôle': roleOf(u), Actif: u.Actif === true });
// Sérialise les changements de comptes dans cette instance pour protéger le dernier super admin.
let busy = false;
export const GET: APIRoute = async ({ locals }) => {
  if (locals.user?.role !== 'super_admin') return json({ error: 'Accès interdit' }, 403);
  try { return json({ users: (await readTable('Utilisateurs')).map(safe) }); }
  catch { return json({ error: 'Lecture des utilisateurs indisponible' }, 502); }
};
export const POST: APIRoute = async ({ request, locals }) => {
  if (locals.user?.role !== 'super_admin') return json({ error: 'Accès interdit' }, 403);
  if (busy) return json({ error: 'Une mise à jour des comptes est en cours' }, 409);
  busy = true;
  try {
    const b = await request.json();
    const id = String(b.id || '');
    if (id && !/^rec[A-Za-z0-9]{14}$/.test(id)) return json({ error: 'Compte invalide' }, 400);
    const fields: Record<string, unknown> = {};
    for (const f of ['Nom', 'Email', 'Accès', 'Actif']) if (f in b.fields) fields[f] = b.fields[f];
    if (typeof fields.Email === 'string') fields.Email = fields.Email.trim().toLowerCase();
    if ('Email' in fields && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(fields.Email))) return json({ error: 'Email invalide' }, 400);
    if ('Accès' in fields && !(ROLES as readonly unknown[]).includes(fields['Accès'])) return json({ error: 'Rôle invalide' }, 400);
    // Miroir dans l'ancien champ « Rôle » pour les rôles historiques ; null pour les deux nouveaux.
    if ('Accès' in fields) fields['Rôle'] = LEGACY.includes(String(fields['Accès'])) ? fields['Accès'] : null;
    if ('Actif' in fields && typeof fields.Actif !== 'boolean') return json({ error: 'État du compte invalide' }, 400);
    const users = await readTable('Utilisateurs');
    if (fields.Email && users.some(u => u.id !== id && String(u.Email).trim().toLowerCase() === fields.Email)) return json({ error: 'Cet email existe déjà' }, 409);
    const old = users.find(u => u.id === id);
    if (id && !old) return json({ error: 'Compte introuvable' }, 404);
    if (roleOf(old ?? {}) === 'super_admin' && old?.Actif === true && (fields.Actif === false || ('Accès' in fields && fields['Accès'] !== 'super_admin'))
      && users.filter(u => roleOf(u) === 'super_admin' && u.Actif === true).length <= 1) return json({ error: 'Impossible de retirer le dernier super admin actif' }, 409);
    if (!id && (!fields.Email || !fields.Nom || !fields['Accès'] || !b.password)) return json({ error: 'Nom, email, rôle et mot de passe requis' }, 400);
    if (b.password) {
      if (typeof b.password !== 'string' || b.password.length < 12 || b.password.length > 200) return json({ error: 'Mot de passe : 12 à 200 caractères' }, 400);
      fields['Mot de passe (chiffré)'] = hashPassword(b.password);
      fields['Nouveau mot de passe'] = null;
    }
    const [record] = await writeRecords('Utilisateurs', id ? 'PATCH' : 'POST', [{ ...(id ? { id } : {}), fields }]);
    return json({ user: safe(record) });
  } catch { return json({ error: 'Gestion du compte indisponible' }, 502); }
  finally { busy = false; }
};
