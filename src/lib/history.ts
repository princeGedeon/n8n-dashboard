// Journal durable local, sans clé ni mot de passe. Dossier privé à sauvegarder/mounter en production.
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from './env';
export type Change = {
  table: string; recordId: string; userId: string; before: Record<string, unknown>;
  after: Record<string, unknown>; date: string; state: 'pending' | 'done' | 'undone';
};
const folder = () => env('HISTORY_DIR') || join(process.cwd(), '.data', 'history');
export async function storeChange(change: Change, id: string = randomUUID()): Promise<string> {
  await mkdir(folder(), { recursive: true, mode: 0o700 });
  await writeFile(join(folder(), `${id}.json`), JSON.stringify(change), { mode: 0o600 });
  return id;
}
export async function loadChange(id: string): Promise<Change> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Opération invalide');
  return JSON.parse(await readFile(join(folder(), `${id}.json`), 'utf8'));
}
export const equalValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export async function listChanges(userId: string) {
  let names: string[];
  try { names = await readdir(folder()); } catch { return []; }
  const list = await Promise.all(names.filter(n => /^[a-f0-9-]{36}\.json$/.test(n)).map(async n => {
    try {
      const c = await loadChange(n.slice(0, -5));
      return c.userId === userId && c.state === 'done' ? { operationId: n.slice(0, -5), table: c.table, date: c.date } : null;
    } catch { return null; }
  }));
  return list.filter((c): c is NonNullable<typeof c> => c !== null).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
}
