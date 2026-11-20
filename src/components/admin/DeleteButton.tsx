import { useState } from 'react';
import { saveRecord, type Rec } from './lib';
export function DeleteButton({ table, id, onSaved }: { table: string; id: string; onSaved: (table: string, r: Rec) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div className="flex items-center gap-2">
    <button type="button" className="btn-light text-red-700" disabled={busy} onClick={async () => {
      setBusy(true); setError('');
      try { onSaved(table, await saveRecord(table, { 'Archivé': true }, id)); }
      catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
      finally { setBusy(false); }
    }}>Supprimer (archiver)</button>
    {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
  </div>;
}
