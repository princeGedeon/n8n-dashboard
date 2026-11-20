import { useState } from 'react';
import { ACCOUNTING_FIELDS, PAYMENT_FIELDS } from '../../lib/permissions';
import { byId, clientName, findCompta, people, frDate, saveRecord, txt, type Data, type Rec } from './lib';
import { Field, TextInput, Select } from './ui';
import { useUnsaved } from './unsaved';
export function FinanceSejour({ data, sejour, onSaved }: { data: Data; sejour: Rec; onSaved: (table: string, r: Rec) => void }) {
  const clients = byId(data.tables.Clients);
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Détail séjour · {frDate(sejour['Date de début'])} → {frDate(sejour['Date de fin'])}</h2>
    <h3 className="font-semibold">Suivi par client</h3>
    {people(sejour).map(p => {
      const c = findCompta(data.tables, sejour.id, p.id);
      return <div className="card" key={p.id}><h4 className="font-semibold mb-3">{clientName(clients[p.id])} · Compta & suivi</h4>
        {c ? <FinanceForm key={c.id + JSON.stringify(c)} data={data} record={c} onSaved={onSaved} />
          : <p className="text-sm text-amber-800">Aucune ligne Comptabilité. Demandez sa création à un administrateur.</p>}
      </div>;
    })}
  </section>;
}
function FinanceForm({ data, record, onSaved }: { data: Data; record: Rec; onSaved: (table: string, r: Rec) => void }) {
  const fields = data.user?.role === 'check_in' ? PAYMENT_FIELDS : ACCOUNTING_FIELDS;
  const [form, setForm] = useState<Record<string, unknown>>(() => Object.fromEntries(fields.map(f => [f, record[f] ?? ''])));
  const clean = useUnsaved(form);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-3">{fields.map(f => <Field key={f} label={f === 'Date_solde' ? 'Solde · date de versement' : f === 'Type_solde' ? 'Solde · type' : f}>
      {data.choices['Comptabilité']?.[f] ? <Select options={data.choices['Comptabilité'][f]} value={form[f]} onChange={v => setForm(s => ({ ...s, [f]: v }))} />
        : <TextInput type={f === 'Tarif individuel' ? 'number' : /date|envoyé|signé|confirmation|tic tac/i.test(f) ? 'date' : 'text'} step="0.01" value={form[f]} onChange={v => setForm(s => ({ ...s, [f]: v }))} />}
    </Field>)}</div>
    <p className="text-xs text-slate-500">Seuls les champs autorisés de cette comptabilité existante sont modifiables.</p>
    <button className="btn" disabled={busy} onClick={async () => {
      setBusy(true); setMessage('');
      try {
        const payload = { ...form };
        if ('Tarif individuel' in payload) payload['Tarif individuel'] = txt(payload['Tarif individuel']) === '' ? null : Number(payload['Tarif individuel']);
        const rec = await saveRecord('Comptabilité', payload, record.id);
        clean(); onSaved('Comptabilité', rec); setMessage('Enregistré');
      } catch (e) { setMessage(e instanceof Error ? e.message : 'Erreur'); }
      finally { setBusy(false); }
    }}>Enregistrer</button>
    <button className="btn-light ml-2" onClick={() => { const reset = Object.fromEntries(fields.map(f => [f, record[f] ?? ''])); setForm(reset); clean(reset); }}>Annuler la saisie</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
