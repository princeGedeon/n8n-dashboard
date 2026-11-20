import { useMemo, useState } from 'react';
import { byId, clientName, euro, findAssoc, findCompta, first, frDate, num, people, totalAcompte, txt, ids, isActive, norm, type Data, type Rec } from './lib';
import { isFinance, isManager } from '../../lib/permissions';
import { Pill, ratioTone, searchClients } from './ui';

export function SeasonView({ data, year, openSejour }: { data: Data; year: string; openSejour: (id: string | null) => void }) {
  const { tables } = data;
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ key: 'debut', asc: true });
  const finance = isFinance(data.user?.role);
  const clients = useMemo(() => byId(tables.Clients), [tables.Clients]);
  const rows = useMemo(
    () => tables['Séjour']
      .filter(s => txt(s['Date de début']).startsWith(year))
      .sort((a, b) => txt(a['Date de début']).localeCompare(txt(b['Date de début'])))
      .map(s => {
        const ps = people(s);
        const comptas = ps.map(p => findCompta(tables, s.id, p.id)).filter(Boolean) as Rec[];
        return {
          s,
          ps,
          debut: txt(s['Date de début']),
          fin: txt(s['Date de fin']),
          chef: clientName(clients[first(s['Chef de groupe']) ?? '']),
          statut: txt(s.Status),
          personnes: ps.length,
          compta: comptas.length,
          signe: comptas.filter(c => c['Contrat signé']).length,
          mail: comptas.filter(c => c['Mail confirmation']).length,
          logement: ps.filter(p => findAssoc(tables, 'logement', s.id, p.id)).length,
          chambres: new Set((tables.Association_Logement ?? []).filter(a => isActive(a) && ids(a.ID_Séjour).includes(s.id)).flatMap(a => ids(a.Logement))).size,
          guide: new Set((tables.Association_Guides ?? []).filter(a => isActive(a) && ids(a.ID_Séjour).includes(s.id)).flatMap(a => ids(a.Guide))).size,
          pecheurs: ps.filter(p => p.role !== 'Accompagnant').length,
          ca: comptas.reduce((n, c) => n + num(c['Tarif individuel']), 0),
          acomptes: comptas.reduce((n, c) => n + totalAcompte(c), 0),
        };
      }),
    [tables, year],
  );
  const tot = rows.reduce((t, r) => ({ ca: t.ca + r.ca, acomptes: t.acomptes + r.acomptes, pers: t.pers + r.ps.length }), { ca: 0, acomptes: 0, pers: 0 });
  const visible = rows.filter(r => norm(`${r.chef} ${r.ps.map(p => clientName(clients[p.id])).join(' ')} ${r.statut}`).includes(norm(query)))
    .sort((a, b) => {
      const av = a[sort.key as keyof typeof a], bv = b[sort.key as keyof typeof b];
      return (typeof av === 'number' && typeof bv === 'number' ? av - bv : txt(av).localeCompare(txt(bv), 'fr', { sensitivity: 'base', numeric: true })) * (sort.asc ? 1 : -1);
    });
  const th = (label: string, key: string) => <th className="p-2" aria-sort={sort.key === key ? sort.asc ? 'ascending' : 'descending' : 'none'}>
    <button className="text-left whitespace-nowrap" onClick={() => setSort(s => ({ key, asc: s.key === key ? !s.asc : true }))}>{label} {sort.key === key ? sort.asc ? '↑' : '↓' : '↕'}</button>
  </th>;

  return (
    <div className="space-y-4">
      <label className="block"><span className="label">Rechercher un dossier séjour</span><input className="input" placeholder="Chef de groupe, participant ou statut…" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <p className="text-xs text-slate-500">{visible.length} dossier(s) · cliquez sur un en-tête pour inverser le tri.</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi label="Séjours" value={String(rows.length)} />
        <Kpi label="Personnes" value={String(tot.pers)} />
        <Kpi label="CA (tarifs)" value={euro(tot.ca)} />
        <Kpi label="TotalAcompte versé" value={euro(tot.acomptes)} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs text-slate-600">
            <tr>
              {th('Arrivée', 'debut')}{th('Départ', 'fin')}{th('Chef de groupe', 'chef')}{th('Personnes', 'personnes')}{th('Statut', 'statut')}
              {th('Compta', 'compta')}{th('Mail conf.', 'mail')}{th('Contrat signé', 'signe')}
              {!finance && <>{th('Lits attribués', 'logement')}{th('Chambres utilisées', 'chambres')}{th('Guides assignés', 'guide')}</>}
              {th('CA', 'ca')}{th('TotalAcompte', 'acomptes')}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={13} className="p-4 text-center text-slate-500">Aucun séjour correspondant en {year}.</td></tr>}
            {visible.map(r => (
              <tr key={r.s.id} className="cursor-pointer border-t border-slate-100 hover:bg-sky-50" onClick={() => openSejour(r.s.id)}>
                <td className="p-2 whitespace-nowrap">{frDate(r.s['Date de début'])}</td>
                <td className="p-2 whitespace-nowrap">{frDate(r.s['Date de fin'])}</td>
                <td className="p-2 font-medium">{clientName(clients[first(r.s['Chef de groupe']) ?? ''])}</td>
                <td className="p-2">{r.ps.length}</td>
                <td className="p-2"><Pill tone={r.s.Status === 'Active' ? 'ok' : r.s.Status === 'Attente' ? 'warn' : 'info'}>{txt(r.s.Status) || '—'}</Pill></td>
                <td className="p-2"><Pill tone={ratioTone(r.compta, r.ps.length)}>{r.compta}/{r.ps.length}</Pill></td>
                <td className="p-2"><Pill tone={ratioTone(r.mail, r.ps.length)}>{r.mail}/{r.ps.length}</Pill></td>
                <td className="p-2"><Pill tone={ratioTone(r.signe, r.ps.length)}>{r.signe}/{r.ps.length}</Pill></td>
                {!finance && <><td className="p-2"><Pill tone={ratioTone(r.logement, r.ps.length)}>{r.logement}/{r.ps.length}</Pill></td>
                <td className="p-2">{r.chambres}</td><td className="p-2">{r.guide}</td></>}
                <td className="p-2 text-right">{euro(r.ca)}</td>
                <td className="p-2 text-right">{euro(r.acomptes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}

export function ClientsView({ data, openClient }: { data: Data; openClient: (id: string | null) => void }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchClients(data.tables.Clients, query, 50), [data.tables.Clients, query]);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className="input" autoFocus placeholder={`Rechercher parmi ${data.tables.Clients.length} clients (nom, email, téléphone)…`} value={query} onChange={e => setQuery(e.target.value)} />
        {isManager(data.user?.role) && <button type="button" className="btn whitespace-nowrap" onClick={() => openClient(null)}>+ Nouveau client</button>}
      </div>
      {query && results.length === 0 && (
        <div className="card text-sm">
          Aucun client trouvé. {isManager(data.user?.role) && <button type="button" className="text-sky-700 underline" onClick={() => openClient(null)}>Créer un nouveau client</button>}
        </div>
      )}
      {results.length > 0 && (
        <ul className="card divide-y divide-slate-100 p-0">
          {results.map(c => (
            <li key={c.id}>
              <button type="button" className="flex w-full flex-wrap items-center gap-x-3 px-4 py-2 text-left text-sm hover:bg-sky-50" onClick={() => openClient(c.id)}>
                <span className="font-medium">{clientName(c)}</span>
                <span className="text-slate-500">{txt(c.Email)}</span>
                <span className="text-slate-500">{txt(c['Numéro de téléphone'])}</span>
                {(!txt(c.Email) || !txt(c['Numéro de téléphone'])) && <Pill tone="warn">incomplet</Pill>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
