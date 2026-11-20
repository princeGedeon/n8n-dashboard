import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientPanel } from './ClientPanel';
import { action, api, txt, type Data, type Rec } from './lib';
import { ContactsView } from './ContactsView';
import { buildContactRows, isToProcess } from './contacts';
import { ClientsView, SeasonView } from './SeasonView';
import { SejourPanel } from './SejourPanel';
import { isFinance, isManager, roleLabel } from '../../lib/permissions';
import { FinanceSejour } from './FinanceSejour';
import { UsersView } from './UsersView';
import { allowNavigation } from './unsaved';
import { confirmOperation } from './confirm';

const TABLEAUX: [number, string][] = [[1, 'Réservations'], [2, 'Check-in'], [3, 'Guides'], [4, 'Cuisine'], [5, 'Trajets aéroport']];

type View =
  | { kind: 'season' }
  | { kind: 'clients' }
  | { kind: 'contacts' }
  | { kind: 'users' }
  | { kind: 'client'; id: string | null }
  | { kind: 'sejour'; id: string | null; preset?: Rec };

export default function Dashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<View>({ kind: 'season' });
  const [year, setYear] = useState(String(new Date().getFullYear() + (new Date().getMonth() >= 8 ? 1 : 0)));
  const [notice, setNotice] = useState('');
  const [operations, setOperations] = useState<{ operationId: string; table: string }[]>([]);
  const manager = isManager(data?.user?.role);
  const finance = isFinance(data?.user?.role);
  const navigate = async (next: View) => { if (await allowNavigation()) setView(next); };
  useEffect(() => {
    const saved = (event: Event) => setOperations(ops => [...ops, (event as CustomEvent).detail].slice(-5));
    window.addEventListener('record-saved', saved);
    return () => window.removeEventListener('record-saved', saved);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api<Data>('/api/admin/data'));
      const history = await api<{ operations: { operationId: string; table: string }[] }>('/api/admin/undo');
      setOperations(history.operations);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Met à jour la copie locale après un enregistrement (pas de rechargement complet)
  const onSaved = useCallback((table: string, rec: Rec) => {
    if (rec['Archivé'] === true) setView({ kind: 'season' });
    setData(d => {
      if (!d) return d;
      const list = d.tables[table] ?? [];
      const i = list.findIndex(r => r.id === rec.id);
      const next = rec['Archivé'] === true ? list.filter(r => r.id !== rec.id)
        : i >= 0 ? list.map(r => (r.id === rec.id ? { ...r, ...rec } : r)) : [...list, rec];
      return { ...d, tables: { ...d.tables, [table]: next } };
    });
  }, []);

  const years = useMemo(() => {
    const s = new Set<string>([year, String(new Date().getFullYear()), String(new Date().getFullYear() + 1)]);
    data?.tables['Séjour'].forEach(r => txt(r['Date de début']) && s.add(txt(r['Date de début']).slice(0, 4)));
    return [...s].sort();
  }, [data, year]);

  const [tabOpen, setTabOpen] = useState(false);
  const [tabSel, setTabSel] = useState<number[]>([1, 2, 3, 4, 5]);

  async function regenerate() {
    if (!tabSel.length) return setNotice('Choisissez au moins un tableau.');
    setNotice('');
    try {
      await action({ type: 'tableaux', annee: year, tableaux: tabSel });
      setTabOpen(false);
      setNotice(`Génération ${year} lancée (tableau${tabSel.length > 1 ? 'x' : ''} ${tabSel.join(', ')}) : à jour dans Google Drive › Tableaux d’ici une à deux minutes.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Erreur');
    }
  }

  const openClient = (id: string | null) => { if (!finance && (id || manager)) void navigate({ kind: 'client', id }); };
  const openSejour = (id: string | null, preset?: Rec) => { if (id || manager) void navigate({ kind: 'sejour', id, preset }); };
  const nouveaux = useMemo(() => (data ? buildContactRows(data.tables).filter(isToProcess).length : 0), [data]);
  const tab = (k: 'season' | 'clients' | 'contacts', label: string) => (
    <button type="button" onClick={() => navigate({ kind: k })}
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${view.kind === k ? 'bg-white text-sky-800 shadow-sm' : 'text-sky-100 hover:bg-sky-700'}`}>
      {label}
    </button>
  );

  return (
    <div>
      <header className="bg-sky-800 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="mr-4 font-semibold">Lapland · Admin</h1>
          <nav className="flex gap-1 rounded-lg bg-sky-900/40 p-1">
            {tab('season', 'Saison')}
            {!finance && tab('clients', 'Clients')}
            {!finance && tab('contacts', nouveaux ? `Contacts (${nouveaux > 99 ? '99+' : nouveaux})` : 'Contacts')}
            {data?.user?.role === 'super_admin' && <button onClick={() => navigate({ kind: 'users' })}>Utilisateurs</button>}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className="rounded-md bg-sky-900/40 px-2 py-1.5 text-sm" value={year} onChange={e => setYear(e.target.value)}>
              {years.map(y => <option key={y} value={y} className="text-slate-800">{y}</option>)}
            </select>
            {manager && <><button type="button" className="rounded-md bg-sky-900/40 px-3 py-1.5 text-sm hover:bg-sky-900" onClick={() => openSejour(null)}>+ Séjour</button>
            <button type="button" className="rounded-md bg-sky-900/40 px-3 py-1.5 text-sm hover:bg-sky-900" onClick={() => setTabOpen(o => !o)}>Générer les tableaux</button></>}
            <button type="button" className="rounded-md bg-sky-900/40 px-3 py-1.5 text-sm hover:bg-sky-900" disabled={loading} onClick={async () => { if (await allowNavigation()) await load(); }}>{loading ? 'Chargement…' : 'Actualiser'}</button>
            <a href="/admin/documentation" className="text-sm underline">Documentation PDF</a>
            {data?.user && <span className="text-xs text-sky-100" title={data.user.email}>{data.user.nom} · {roleLabel[data.user.role]}</span>}
            <form method="post" action="/api/admin/logout"><button className="rounded-md px-3 py-1.5 text-sm hover:bg-sky-900">Déconnexion</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 p-4">
        {manager && tabOpen && (
          <div className="card space-y-3">
            <h2 className="font-semibold">Générer les tableaux de la saison {year}</h2>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-1 font-medium">
                <input type="checkbox" checked={tabSel.length === TABLEAUX.length} onChange={e => setTabSel(e.target.checked ? TABLEAUX.map(t => t[0]) : [])} /> Tous
              </label>
              {TABLEAUX.map(([n, label]) => (
                <label key={n} className="flex items-center gap-1">
                  <input type="checkbox" checked={tabSel.includes(n)}
                    onChange={e => setTabSel(s => (e.target.checked ? [...s, n] : s.filter(x => x !== n)).sort())} /> {n}. {label}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-light" onClick={() => setTabOpen(false)}>Annuler</button>
              <button type="button" className="btn" disabled={!tabSel.length} onClick={regenerate}>Générer ({tabSel.length})</button>
            </div>
          </div>
        )}
        {notice && <p className="rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-900 ring-1 ring-sky-200">{notice}</p>}
        {operations.map(op => <div className="rounded bg-emerald-50 p-2 text-sm" key={op.operationId}>Modification enregistrée ({op.table}). <button className="underline" onClick={async () => {
          if (!await confirmOperation('Restaurer les valeurs précédentes ? L’annulation est refusée si quelqu’un a changé ces valeurs entre-temps.')) return;
          try {
            const result = await api<{ table: string; record: Rec }>('/api/admin/undo', { operationId: op.operationId });
            onSaved(result.table, result.record); setOperations(ops => ops.filter(o => o.operationId !== op.operationId)); setNotice('Modification annulée.');
          } catch (e) { setNotice(e instanceof Error ? e.message : 'Erreur'); }
        }}>Annuler cette opération</button></div>)}
        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error} <button type="button" className="underline" onClick={load}>Réessayer</button>
          </p>
        )}
        {!data && !error && <p className="text-sm text-slate-500">Chargement des données Airtable…</p>}
        {data && (view.kind === 'client' || view.kind === 'sejour') && (
          <button type="button" className="text-sm text-sky-700 hover:underline" onClick={() => navigate({ kind: view.kind === 'client' ? 'clients' : 'season' })}>← Retour</button>
        )}
        {data && view.kind === 'season' && <SeasonView data={data} year={year} openSejour={openSejour} />}
        {data && !finance && view.kind === 'clients' && <ClientsView data={data} openClient={openClient} />}
        {data && !finance && view.kind === 'contacts' && <ContactsView data={data} onSaved={onSaved} openSejour={openSejour} openClient={openClient} />}
        {data?.user?.role === 'super_admin' && view.kind === 'users' && <UsersView />}
        {data && !finance && view.kind === 'client' && (
          <ClientPanel key={view.id ?? 'new'} data={data} clientId={view.id} onSaved={onSaved} openClient={openClient} openSejour={openSejour} />
        )}
        {data && finance && view.kind === 'sejour' && data.tables['Séjour'].find(s => s.id === view.id) && <FinanceSejour data={data} sejour={data.tables['Séjour'].find(s => s.id === view.id)!} onSaved={onSaved} />}
        {data && !finance && view.kind === 'sejour' && (
          <SejourPanel key={view.id ?? 'new'} data={data} sejourId={view.id} preset={view.preset} onSaved={onSaved} openSejour={id => openSejour(id)} openClient={openClient} />
        )}
      </main>
    </div>
  );
}
