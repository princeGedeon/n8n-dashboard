import { useEffect, useState } from 'react';
import { api, type Rec } from './lib';
import { ROLES, roleLabel } from '../../lib/permissions';
import { confirmOperation } from './confirm';
import { Field, TextInput, Select } from './ui';
export function UsersView() {
  const [users, setUsers] = useState<Rec[]>([]);
  const [form, setForm] = useState<Rec>({ id: '', Nom: '', Email: '', 'Rôle': 'staff', Actif: true });
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api<{ users: Rec[] }>('/api/admin/users').then(d => setUsers(d.users)).catch(e => setMessage(e.message));
  useEffect(() => { load(); }, []);
  return <section className="space-y-4"><h2 className="text-xl font-semibold">Utilisateurs</h2>
    <div className="card space-y-2">{users.map(u => <button key={u.id} className="block text-sm text-sky-800" onClick={() => { setForm({ ...u }); setPassword(''); }}>{u.Nom} · {u.Email} · {roleLabel[u['Rôle']]} · {u.Actif ? 'actif' : 'désactivé'}</button>)}</div>
    <div className="card grid gap-3 sm:grid-cols-2">
      <Field label="Nom"><TextInput value={form.Nom} onChange={v => setForm(f => ({ ...f, Nom: v }))} /></Field>
      <Field label="Email"><TextInput type="email" value={form.Email} onChange={v => setForm(f => ({ ...f, Email: v }))} /></Field>
      <Field label="Rôle"><Select options={ROLES.map(r => ({ value: r, label: roleLabel[r] }))} value={form['Rôle']} onChange={v => setForm(f => ({ ...f, 'Rôle': v }))} /></Field>
      <Field label="Nouveau mot de passe (12 caractères minimum ; vide = inchangé)"><TextInput type="password" autoComplete="new-password" value={password} onChange={setPassword} /></Field>
      <label><input type="checkbox" checked={!!form.Actif} onChange={e => setForm(f => ({ ...f, Actif: e.target.checked }))} /> Compte actif</label>
      <div className="flex gap-2"><button className="btn-light" onClick={() => { setForm({ id: '', Nom: '', Email: '', 'Rôle': 'staff', Actif: true }); setPassword(''); }}>Nouveau / annuler la saisie</button>
        <button className="btn" disabled={busy} onClick={async () => {
          if (!await confirmOperation({
            title: form.id ? 'Confirmer la modification du compte' : 'Confirmer la création du compte',
            message: password ? 'Le mot de passe sera remplacé immédiatement. Cette action ne peut pas être annulée.' : 'Les accès de ce compte seront mis à jour à sa prochaine requête.',
            details: [['Email', form.Email], ['Rôle', roleLabel[form['Rôle']]], ['Compte actif', form.Actif ? 'oui' : 'non'], ...(password ? [['Mot de passe', 'remplacé'] as [string, string]] : [])],
            confirmLabel: 'Enregistrer',
          })) return;
          setBusy(true);
          try { const { id, 'Rôle': role, ...rest } = form; await api('/api/admin/users', { id, fields: { ...rest, 'Accès': role }, ...(password ? { password } : {}) }); setPassword(''); setMessage('Compte enregistré'); await load(); }
          catch (e) { setMessage(e instanceof Error ? e.message : 'Erreur'); }
          finally { setBusy(false); }
        }}>Enregistrer</button></div>
    </div>
    {message && <p role="status">{message}</p>}
    <p className="text-sm text-slate-500">Les comptes sont désactivés plutôt que supprimés. Le dernier super admin actif est protégé.</p>
  </section>;
}
