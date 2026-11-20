import { norm, txt, type Rec, type Tables } from './lib';

export type ContactStatut = 'Prospect' | 'Client' | 'Sans statut';
export type ContactRow = {
  contact: Rec;
  prospect?: Rec;
  client?: Rec;
  statut: ContactStatut;
  suivi: string;
};

const emails = (r: Rec) => [r.Email, r.AutreEmail].map(txt).join(' ')
  .toLowerCase().split(/[\s,;]+/).filter(s => s.includes('@'));

// Contact est la table maîtresse (clients + prospects). Prospects apporte le suivi,
// Clients la fiche séjour. Rapprochement : ID Airtable du Contact, puis email.
export function buildContactRows(tables: Tables): ContactRow[] {
  const prospects = tables.Prospects ?? [];
  const clients = tables.Clients ?? [];
  const byContact = new Map<string, Rec>();
  const prospectByEmail = new Map<string, Rec>();
  const clientByEmail = new Map<string, Rec>();

  for (const p of prospects) {
    const contactId = txt(p['Contact ID']);
    if (contactId) byContact.set(contactId, p);
    for (const e of emails(p)) if (!prospectByEmail.has(e)) prospectByEmail.set(e, p);
  }
  for (const c of clients) for (const e of emails(c)) if (!clientByEmail.has(e)) clientByEmail.set(e, c);

  return (tables.Contact ?? []).filter(c => txt(c.Nom) || txt(c.Prenom) || txt(c.Email) || txt(c['Clé primaire (Nom + Prénom)'])).map(contact => {
    const mails = emails(contact);
    const prospect = byContact.get(contact.id) ?? mails.map(e => prospectByEmail.get(e)).find(Boolean);
    const client = mails.map(e => clientByEmail.get(e)).find(Boolean);
    const statut = (txt(contact.Statut) || (prospect ? 'Prospect' : 'Sans statut')) as ContactStatut;
    const suivi = txt(prospect?.['Statut prospect']) || (statut === 'Client' ? 'Client' : 'Sans suivi');
    return { contact, prospect, client, statut, suivi };
  });
}

export const contactName = (c: Rec) =>
  [txt(c.Prenom), txt(c.Nom).toUpperCase()].filter(Boolean).join(' ')
  || txt(c['Clé primaire (Nom + Prénom)']) || '(sans nom)';

export const contactEmail = (c: Rec) => txt(c.Email) || txt(c.AutreEmail);

// Un contact à traiter : prospect sans suivi, ou suivi encore ouvert.
export const isToProcess = (r: ContactRow) =>
  r.statut === 'Prospect' && (!r.prospect || r.suivi === 'Nouveau' || r.suivi === 'En cours');

export const contactHaystack = (r: ContactRow) => norm([
  r.contact.Prenom, r.contact.Nom, r.contact['Clé primaire (Nom + Prénom)'], r.contact.Email, r.contact.AutreEmail,
  r.contact['Numéro de téléphone'], r.contact.City, r.contact['Postal Code'], r.contact.Source, r.contact['ID Contact'],
  r.prospect?.['Statut prospect'], r.prospect?.['Traité par'],
].map(txt).join(' '));
