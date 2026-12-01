import type { APIRoute } from 'astro';
import { AUDITED, primaryKey, WRITABLE } from '../../../lib/fields';
import { findClientsByEmail, N8nError, pourcentageForYear, writeRecords, readTable, q } from '../../../lib/n8n';
import { canSave } from '../../../lib/permissions';
import { storeChange, type Change } from '../../../lib/history';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Enregistre une ligne : { table, id?, fields, force? }
// id absent → création ; id présent → modification. Seuls les champs autorisés sont transmis.
export const POST: APIRoute = async ({ request, locals }) => {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Requête invalide' }, 400);
  }
  const table = String(body?.table ?? '');
  const allowed = WRITABLE[table];
  if (!allowed) return json({ error: `Table non modifiable : ${table}` }, 400);
  const id = body?.id ? String(body.id) : '';
  if (id && !/^rec[A-Za-z0-9]{14}$/.test(id)) return json({ error: 'Identifiant invalide' }, 400);
  if (!body.fields || typeof body.fields !== 'object' || Array.isArray(body.fields)) return json({ error: 'Champs invalides' }, 400);
  if (!canSave(locals.user?.role, table, id, Object.keys(body.fields))) return json({ error: 'Opération interdite pour votre profil' }, 403);
  if (Object.keys(body.fields).some(f => !allowed.includes(f))) return json({ error: 'Champ non modifiable' }, 400);

  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body?.fields ?? {})) {
    if (!allowed.includes(k)) continue;
    fields[k] = typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v;
  }
  if (!Object.keys(fields).length) return json({ error: 'Aucun champ à enregistrer' }, 400);

  try {
    for (const key of ['Date_acompte 1', 'Date_acompte 2', 'Date_solde', 'Mail confirmation', 'Contrat envoyé', 'Contrat signé', 'Email tic tac', 'Date de facture']) {
      const v = fields[key];
      if (v !== undefined && v !== null && (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)))) return json({ error: `Date invalide : ${key}` }, 400);
    }
    if (fields.Type_solde != null && !['VIREMENT', 'CB', 'CASH'].includes(String(fields.Type_solde))) return json({ error: 'Type de solde invalide' }, 400);
    if (fields['Numéro de facture'] != null && String(fields['Numéro de facture']).length > 60) return json({ error: 'Numéro de facture trop long' }, 400);
    if (fields['Signature prestataire'] != null && !['DocuSeal', 'Yousign'].includes(String(fields['Signature prestataire']))) return json({ error: 'Prestataire de signature invalide' }, 400);
    if (fields['Signature environnement'] != null && !['Test', 'Production'].includes(String(fields['Signature environnement']))) return json({ error: 'Environnement de signature invalide' }, 400);
    if ('Apposer signature bailleur' in fields) {
      if (typeof fields['Apposer signature bailleur'] !== 'boolean') return json({ error: 'Valeur invalide : Apposer signature bailleur' }, 400);
      // Traçabilité de l'autorisation : renseignée par le serveur, jamais par le navigateur
      const on = fields['Apposer signature bailleur'] === true;
      fields['Signature bailleur autorisée par'] = on && locals.user ? `${locals.user.nom} <${locals.user.email}>` : null;
      fields['Date autorisation signature bailleur'] = on ? new Date().toISOString() : null;
    }
    if (fields['Archivé'] === true) {
      if (!id) return json({ error: 'Impossible d’archiver une nouvelle fiche' }, 400);
      if (table === 'Clients') {
        const stays = await readTable('Séjour');
        if (stays.some(s => s['Archivé'] !== true && ['Chef de groupe', 'Participants (Séjour)', 'Accompagnants (Séjour)'].some(f => Array.isArray(s[f]) && (s[f] as string[]).includes(id)))) {
          return json({ error: 'Ce client est lié à un séjour non archivé : archivez d’abord le séjour.' }, 409);
        }
      }
      if (table === 'Comptabilité') {
        const [c] = await readTable(table, `RECORD_ID()=${q(id)}`);
        if (c && ['Date_acompte 1', 'Date_acompte 2', 'Date_solde', 'Contrat signé', 'Signature ID'].some(f => !!c[f])) return json({ error: 'Une comptabilité avec paiement ou contrat signé ne peut pas être supprimée.' }, 409);
      }
    }
    if (table === 'Clients') {
      if ('Nom' in fields && 'Prenom' in fields) fields['Clé primaire (Nom + Prénom)'] = primaryKey(fields.Nom, fields.Prenom);
      if (!id) {
        if (!fields.Nom && !fields.Prenom) return json({ error: 'Nom ou prénom obligatoire' }, 400);
        if (fields.Email && !body.force) {
          const existing = await findClientsByEmail(String(fields.Email));
          if (existing.length) return json({ error: 'Un client existe déjà avec cet email', existingId: existing[0].id }, 409);
        }
        fields["Date d'entrée (Client)"] ??= new Date().toISOString().slice(0, 10);
      }
    }
    if (table === 'Séjour' && fields['Date de début'] && !fields.Pourcentage_acompte_annee) {
      const pct = await pourcentageForYear(fields['Date de début']);
      if (pct) fields.Pourcentage_acompte_annee = pct;
    }
    if (AUDITED.has(table) && locals.user) {
      const who = `${locals.user.nom} <${locals.user.email}>`;
      fields['Modifié par'] = who;
      fields['Date modification'] = new Date().toISOString();
      if (!id) fields['Créé par'] = who;
    }
    let change: Change | undefined;
    let operationId: string | undefined;
    if (id) {
      const [previous] = await readTable(table, `RECORD_ID()=${q(id)}`);
      if (!previous) return json({ error: 'Enregistrement introuvable' }, 404);
      change = { table, recordId: id, userId: locals.user!.id, date: new Date().toISOString(), state: 'pending',
        before: Object.fromEntries(Object.keys(fields).map(f => [f, previous[f] ?? null])), after: fields };
      operationId = await storeChange(change);
    }
    const [record] = await writeRecords(table, id ? 'PATCH' : 'POST', [id ? { id, fields } : { fields }]);
    if (!record?.id) return json({ error: 'Airtable n’a pas renvoyé la ligne enregistrée, actualisez la page' }, 502);
    if (change && operationId) {
      change.after = Object.fromEntries(Object.keys(fields).map(f => [f, record[f] ?? null]));
      change.state = 'done';
      await storeChange(change, operationId);
    }
    return json({ record, operationId });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erreur' }, e instanceof N8nError ? e.status : 500);
  }
};
