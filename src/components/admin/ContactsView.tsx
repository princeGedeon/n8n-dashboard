import { useMemo, useState } from 'react';
import { ApiError, frDate, norm, saveRecord, today, txt, type Data, type Rec } from './lib';
import { contactEmail, contactHaystack, contactName, isToProcess, buildContactRows, type ContactRow } from './contacts';
import { Pill } from './ui';
import { isManager } from '../../lib/permissions';

const SUIVIS = ['Nouveau', 'En cours', 'Converti', 'Perdu'];
const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'info'> = {
  Nouveau: 'warn', 'En cours': 'info', Converti: 'ok', Perdu: 'bad', Client: 'ok', 'Sans suivi': 'info',
};

const clientFields = (c: Rec) => ({
  Nom: txt(c.Nom), Prenom: txt(c.Prenom), Email: txt(c.Email) || null, 'Numéro de téléphone': txt(c['Numéro de téléphone']) || null,
  'Régime alimentaire': txt(c['Régime alimentaire']) || null, Taille: txt(c.Taille) || null, Moucheur: c.Moucheur === true,
  'Address Line 1': txt(c['Address Line 1']) || null, 'Address Line 2': txt(c['Address Line 2']) || null,
  'Postal Code': txt(c['Postal Code']) || null, City: txt(c.City) || null, Country: txt(c.Country) || null,
  Source: txt(c.Source) || null,
});

const prospectFields = (c: Rec, statut: string, me: string) => ({
  'Clé primaire (Nom + Prénom)': txt(c['Clé primaire (Nom + Prénom)']) || [txt(c.Nom), txt(c.Prenom)].filter(Boolean).join(' '),
  Nom: txt(c.Nom), Prenom: txt(c.Prenom), Email: txt(c.Email) || null, 'Numéro de téléphone': txt(c['Numéro de téléphone']) || null,
  'Régime alimentaire': txt(c['Régime alimentaire']) || null, Taille: txt(c.Taille) || null, Moucheur: c.Moucheur === true,
  'Address Line 1': txt(c['Address Line 1']) || null, 'Postal Code': txt(c['Postal Code']) || null,
  City: txt(c.City) || null, Country: txt(c.Country) || null, Source: txt(c.Source) || null,
  'Formule du séjour': txt(c['Formule du séjour']) || null, 'Nombre de pêcheurs': Number(c['Nombre de pêcheurs']) || null,
  nbreAccompagnant: Number(c.nbreAccompagnant) || null, 'Période souhaitée': txt(c['Période souhaitée']) || null,
  'Statut prospect': statut, 'Traité par': me, 'Contact ID': c.id, "Date d'entrée (Prospect)": today(),
});

export function ContactsView({ data, onSaved, openSejour, openClient }: {
  data: Data; onSaved: (table: string, r: Rec) => void;
  openSejour: (id: string | null, preset?: Rec) => void; openClient: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('tous');
  const [sort, setSort] = useState('nom');
  const [limit, setLimit] = useState(120);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const manager = isManager(data.user?.role);
  const me = data.user?.nom ?? '';
  const all = useMemo(() => buildContactRows(data.tables), [data.tables]);

  const filtered = useMemo(() => {
    const q = contactHaystack;
    return all.filter(r => {
      if (filter === 'a_traiter' && !isToProcess(r)) return false;
      if (filter === 'prospects' && r.statut !== 'Prospect') return false;
      if (filter === 'clients' && r.statut !== 'Client') return false;
      if (filter === 'sans_suivi' && !(r.statut === 'Prospect' && !r.prospect)) return false;
      if (['Nouveau', 'En cours', 'Converti', 'Perdu'].includes(filter) && r.suivi !== filter) return false;
      return !query.trim() || q(r).includes(norm(query));
    });
  }, [all, filter, query]);

  const sorted = useMemo(() => {
    const name = (r: ContactRow) => contactName(r.contact).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const cmp = (a: ContactRow, b: ContactRow) => {
      if (sort === 'recent') return txt(b.contact['Date modification']).localeCompare(txt(a.contact['Date modification']));
      if (sort === 'ville') return txt(a.contact.City).localeCompare(txt(b.contact.City), 'fr', { numeric: true });
      if (sort === 'statut') return `${a.statut} ${a.suivi}`.localeCompare(`${b.statut} ${b.suivi}`) || name(a).localeCompare(name(b));
      if (sort === 'suivi') return a.suivi.localeCompare(b.suivi) || name(a).localeCompare(name(b));
      return name(a).localeCompare(name(b));
    };
    return [...filtered].sort(cmp);
  }, [filtered, sort]);

  const shown = sorted.slice(0, limit);

  async function ensureClient(r: ContactRow): Promise<Rec | undefined> {
    if (r.client) return r.client;
    const email = contactEmail(r.contact).toLowerCase();
    if (!email) throw new Error('Email obligatoire pour créer la fiche client.');
    const existing = (data.tables.Clients ?? []).find(c => txt(c.Email).toLowerCase() === email || txt(c.AutreEmail).toLowerCase() === email);
    if (existing) return existing;
    try {
      const client = await saveRecord('Clients', clientFields(r.contact));
      onSaved('Clients', client);
      return client;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.data?.existingId) {
        const client = { id: String(e.data.existingId) };
        onSaved('Clients', client);
        return client;
      }
      throw e;
    }
  }

  async function qualify(r: ContactRow, statut: string) {
    setErr(''); setBusy(r.contact.id);
    try {
      const fields = r.prospect
        ? { 'Statut prospect': statut, 'Traité par': me, ...(txt(r.prospect['Contact ID']) ? {} : { 'Contact ID': r.contact.id }) }
        : prospectFields(r.contact, statut, me);
      onSaved('Prospects', await saveRecord('Prospects', fields, r.prospect?.id));
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur';
      if (!message.startsWith('Opération annulée')) setErr(message);
    } finally { setBusy(''); }
  }

  async function convert(r: ContactRow) {
    setErr(''); setBusy(r.contact.id);
    try {
      const client = await ensureClient(r);
      if (!client) throw new Error('Fiche client introuvable.');
      const p = r.prospect;
      const c = r.contact;
      const notes = [
        `Contact du ${frDate(c['Date modification']) !== '—' ? frDate(c['Date modification']) : 'jour'}${txt(c.Source) ? ` · source : ${txt(c.Source)}` : ''}.`,
        Number(p?.nbreAccompagnant ?? c.nbreAccompagnant) ? `Accompagnants annoncés : ${p?.nbreAccompagnant ?? c.nbreAccompagnant}` : '',
        txt(p?.Vols) && `Vols : ${txt(p?.Vols)}`,
        txt(c['Notes relance']) && `Notes : ${txt(c['Notes relance'])}`,
      ].filter(Boolean).join('\n');
      openSejour(null, {
        id: '', Status: 'Attente',
        'Date de début': txt(p?.['Date début souhaitée']),
        'Date de fin': txt(p?.['Date fin souhaitée']),
        Formule: txt(p?.['Formule du séjour']) || txt(c['Formule du séjour']),
        'Nombre de pêcheurs': Number(p?.['Nombre de pêcheurs'] ?? c['Nombre de pêcheurs']) || 1,
        'Chef de groupe': [client.id],
        'Brief attentes': txt(p?.['Brief attentes']),
        Remarques: notes,
        _contactId: c.id,
        _prospectId: p?.id,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur';
      if (!message.startsWith('Opération annulée')) setErr(message);
    } finally { setBusy(''); }
  }

  async function createClient(r: ContactRow) {
    setErr(''); setBusy(r.contact.id);
    try {
      const client = await ensureClient(r);
      if (client?.id) openClient(client.id);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Erreur';
      if (!message.startsWith('Opération annulée')) setErr(message);
    } finally { setBusy(''); }
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Contacts <span className="text-sm font-normal text-slate-500">({all.length})</span></h2>
        <input className="input w-64" placeholder="Nom, email, téléphone, ville, ID…" value={query}
          onChange={e => { setQuery(e.target.value); setLimit(120); }} />
        <select className="input w-44" value={filter} onChange={e => { setFilter(e.target.value); setLimit(120); }}>
          <option value="tous">Tous les contacts</option>
          <option value="a_traiter">À traiter</option>
          <option value="prospects">Prospects</option>
          <option value="clients">Clients</option>
          <option value="Nouveau">Nouveau</option>
          <option value="En cours">En cours</option>
          <option value="Converti">Converti</option>
          <option value="Perdu">Perdu</option>
          <option value="sans_suivi">Sans suivi</option>
        </select>
        <select className="input w-40" value={sort} onChange={e => setSort(e.target.value)} aria-label="Trier">
          <option value="nom">Nom (A→Z)</option>
          <option value="recent">Modifié récemment</option>
          <option value="statut">Statut</option>
          <option value="suivi">Suivi</option>
          <option value="ville">Ville</option>
        </select>
      </div>
      <p className="text-xs text-slate-500">{sorted.length} contact(s) affiché(s) sur {all.length} · la recherche porte sur toute la table Contact.</p>
      {err && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {shown.length === 0 && <p className="text-sm text-slate-500">Aucun contact ne correspond à ce filtre.</p>}
      <div className="divide-y divide-slate-100">
        {shown.map(r => {
          const c = r.contact;
          const p = r.prospect;
          const sejour = txt(p?.['Séjour créé']);
          const email = contactEmail(c);
          const dates = p?.['Date début souhaitée'] ? `${frDate(p['Date début souhaitée'])} → ${frDate(p['Date fin souhaitée'])}` : '';
          return (
            <div key={c.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
              <div className="min-w-64 flex-1 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{contactName(c)}</span>
                  <Pill tone={r.statut === 'Client' ? 'ok' : r.statut === 'Prospect' ? 'info' : 'warn'}>{r.statut}</Pill>
                  {r.statut === 'Prospect' && <Pill tone={TONE[r.suivi] ?? 'info'}>{r.suivi}</Pill>}
                  {r.client && <Pill tone="ok">Fiche client</Pill>}
                </p>
                <p className="text-xs text-slate-500">
                  {email || 'sans email'}{txt(c['Numéro de téléphone']) && ` · ${txt(c['Numéro de téléphone'])}`}
                  {[txt(c.City), txt(c['Postal Code'])].filter(Boolean).length > 0 && ` · ${[txt(c.City), txt(c['Postal Code'])].filter(Boolean).join(' ')}`}
                </p>
                {(dates || txt(c['Formule du séjour']) || Number(c['Nombre de pêcheurs']) > 0) && (
                  <p className="text-slate-700">
                    {dates || txt(c['Période souhaitée']) || 'dates ?'}
                    {` · ${txt(p?.['Formule du séjour']) || txt(c['Formule du séjour']) || 'formule ?'}`}
                    {` · ${Number(p?.['Nombre de pêcheurs'] ?? c['Nombre de pêcheurs']) || '?'} pêcheur(s)`}
                    {Number(p?.nbreAccompagnant ?? c.nbreAccompagnant) ? ` + ${p?.nbreAccompagnant ?? c.nbreAccompagnant} accompagnant(s)` : ''}
                  </p>
                )}
                {txt(p?.['Brief attentes'] || c['Notes relance']) && (
                  <p className="whitespace-pre-wrap text-xs text-slate-600">{txt(p?.['Brief attentes'] || c['Notes relance'])}</p>
                )}
                <p className="text-xs text-slate-500">
                  Source : {txt(c.Source) || '—'}
                  {txt(p?.['Traité par']) && ` · traité par ${txt(p?.['Traité par'])}`}
                  {txt(c['Date modification']) && ` · modifié le ${frDate(c['Date modification'])}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {sejour && <button type="button" className="btn-light" onClick={() => openSejour(sejour)}>Voir le séjour</button>}
                {manager && r.statut === 'Prospect' && !sejour && (
                  <button type="button" className="btn" disabled={busy === c.id} onClick={() => convert(r)}>
                    {busy === c.id ? '…' : 'Convertir en séjour'}
                  </button>
                )}
                {r.client && <button type="button" className="btn-light" onClick={() => openClient(r.client!.id)}>Fiche client</button>}
                {manager && r.statut === 'Client' && !r.client && (
                  <button type="button" className="btn-light" disabled={busy === c.id} onClick={() => createClient(r)}>
                    {busy === c.id ? '…' : 'Créer la fiche client'}
                  </button>
                )}
                {manager && r.statut === 'Prospect' && (
                  <select className="input w-32" value={p?.['Statut prospect'] || ''} disabled={busy === c.id}
                    onChange={e => qualify(r, e.target.value)} aria-label={`Suivi de ${contactName(c)}`}>
                    <option value="" disabled>À qualifier</option>
                    {SUIVIS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {shown.length < sorted.length && (
        <button type="button" className="btn-light" onClick={() => setLimit(n => n + 120)}>
          Afficher {Math.min(120, sorted.length - shown.length)} contact(s) de plus
        </button>
      )}
    </div>
  );
}
