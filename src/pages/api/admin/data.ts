import type { APIRoute } from 'astro';
import { ADMIN_TABLES, CLIENT_FIELDS, CONTACT_FIELDS, PROSPECT_FIELDS } from '../../../lib/fields';
import { readSchema, readTable } from '../../../lib/n8n';
import { isFinance } from '../../../lib/permissions';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const pick = (r: Record<string, unknown>, fields: string[]) =>
  Object.fromEntries([['id', r.id], ...fields.filter(f => f in r).map(f => [f, r[f]])]);

// Toutes les données du dashboard en un appel (le navigateur filtre ensuite sans requête)
export const GET: APIRoute = async ({ locals }) => {
  try {
    const finance = isFinance(locals.user?.role);
    // Check-in : paiement du solde seulement. Comptable : compta, facture et document signé.
    const comptaFields = ['Client', 'ID_Séjour', 'Formule', 'Type', 'Tarif individuel', 'Date_acompte 1', 'Type_acompte 1', 'Montant_acompte_1', 'Date_acompte 2', 'Type_acompte 2', 'Montant_acompte_2', 'Date_solde', 'Type_solde', 'Montant_solde', 'Mail confirmation', 'Contrat envoyé', 'Contrat signé', 'Email tic tac', 'Signature statut', 'Signature client le',
      ...(locals.user?.role === 'comptable' ? ['Numéro de facture', 'Date de facture', 'Contrat signé PDF'] : [])];
    const requested = finance ? ['Clients', 'Séjour', 'Comptabilité'] : [...ADMIN_TABLES];
    const [schema, ...lists] = await Promise.all([readSchema(), ...requested.map(t => readTable(t))]);
    lists.forEach((list, i) => { lists[i] = list.filter(r => r['Archivé'] !== true); });
    const tables: Record<string, unknown[]> = {};
    ADMIN_TABLES.forEach(t => { tables[t] = []; });
    requested.forEach((t, i) => {
      tables[t] =
        finance ? lists[i].map(r => pick(r, t === 'Clients' ? ['Nom', 'Prenom', 'Clé primaire (Nom + Prénom)']
          : t === 'Séjour' ? ['Date de début', 'Date de fin', 'Chef de groupe', 'Participants (Séjour)', 'Accompagnants (Séjour)', 'Status', 'Formule']
          : comptaFields))
          : t === 'Contact' ? lists[i].map(r => pick(r, CONTACT_FIELDS))
            : t === 'Clients' ? lists[i].map(r => pick(r, CLIENT_FIELDS))
          : t === 'Prospects' ? lists[i].map(r => pick(r, PROSPECT_FIELDS))
            : lists[i];
    });
    const choices: Record<string, Record<string, string[]>> = {};
    for (const t of schema.tables) {
      for (const f of t.fields) if (f.choices) (choices[t.name] ??= {})[f.name] = f.choices;
    }
    return json({ tables, choices, user: locals.user, loadedAt: new Date().toISOString() });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erreur de chargement' }, 502);
  }
};
