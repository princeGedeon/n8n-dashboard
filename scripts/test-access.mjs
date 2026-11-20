// Tests navigateur et API avec un faux n8n local : aucune donnée réelle, aucun email envoyé.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const port = 14539, upstream = 14538, base = `http://127.0.0.1:${port}`;
const secret = 'TEST_ONLY_NO_REAL_SECRET_abcdefghijklmnopqrstuvwxyz';
const id = s => 'rec' + s.replace(/[^A-Za-z0-9]/g, '').padEnd(14, '0').slice(0, 14);
const roles = ['super_admin', 'admin', 'staff', 'check_in', 'comptable'];
const users = roles.map(role => ({ id: id(role), Email: `${role}@example.invalid`, Nom: role, 'Rôle': role, Actif: true }));
const data = {
  Utilisateurs: users,
  Clients: [{ id: id('alice'), Nom: 'DUPONT', Prenom: 'Alice', Email: 'alice@example.invalid', City: 'Lyon' }, { id: id('bob'), Nom: 'MARTIN', Prenom: 'Bob', Email: 'bob@example.invalid' }],
  'Séjour': [
    { id: id('stay1'), 'Date de début': '2027-06-04', 'Date de fin': '2027-06-11', 'Chef de groupe': [id('alice')], 'Participants (Séjour)': [id('bob')], Status: 'Active', Formule: 'F1' },
    { id: id('stay2'), 'Date de début': '2027-07-02', 'Date de fin': '2027-07-09', 'Chef de groupe': [id('bob')], Status: 'Attente', Formule: 'F2' },
  ],
  'Comptabilité': [{ id: id('compta1'), Client: [id('alice')], 'ID_Séjour': [id('stay1')], 'Tarif individuel': 1800, Montant_acompte_1: 500, 'Date_acompte 1': '2027-01-02', Montant_acompte_2: 300, Montant_solde: 1000, Type_solde: 'CB' }],
  Logement: [{ id: id('room'), Titre: 'Chambre 1', 'Résidence': 'Lodge', 'Nombre de lits': 2 }],
  Association_Logement: [{ id: id('log1'), 'ID_Séjour': [id('stay1')], Clients: [id('alice'), id('bob')], Logement: [id('room')], Statut: 'Active' }],
  Association_Guides: [
    { id: id('ag1'), 'ID_Séjour': [id('stay1')], Client: [id('alice')], Guide: [id('guide')], Statut: 'Active' },
    { id: id('ag2'), 'ID_Séjour': [id('stay1')], Client: [id('bob')], Guide: [id('guide')], Statut: 'Active' },
  ],
  Staff: [{ id: id('guide'), 'Prénom NOM': 'Guide Démonstration', Profil: ['Guide'] }], Bateau: [], Association_bateau: [], Materiel: [], Association_Materiel: [], Trajet: [], Pourcentage_Annee: [],
  Prospects: [{ id: id('prospect1'), 'Contact ID': id('contactprospect'), 'Statut prospect': 'Nouveau', Nom: 'ROBERT', Prenom: 'Chloé', Email: 'chloe@example.invalid', 'Date début souhaitée': '2027-08-01', 'Date fin souhaitée': '2027-08-08', 'Nombre de pêcheurs': 2 }],
  Contact: [
    { id: id('contactalice'), Nom: 'DUPONT', Prenom: 'Alice', Email: 'alice@example.invalid', Statut: 'Client', City: 'Lyon' },
    { id: id('contactprospect'), Nom: 'ROBERT', Prenom: 'Chloé', Email: 'chloe@example.invalid', Statut: 'Prospect', City: 'Annecy', Source: 'Formulaire web' },
    { id: id('contactlegacy'), Nom: 'BERNARD', Prenom: 'Lucas', Email: 'lucas@example.invalid', Statut: 'Prospect', City: 'Grenoble', Source: 'Import' },
  ],
};
let writes = 0;
const selections = {
  'Séjour': { Status: ['Active', 'Attente', 'Inactive'], Formule: ['F1', 'F2'] },
  'Comptabilité': { Type_solde: ['VIREMENT', 'CB', 'CASH'], Formule: ['F1', 'F2'], Type: ['Participant', 'Accompagnant'] },
};
const historyDir = await mkdtemp(join(tmpdir(), 'lapland-history-test-'));
const mock = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const json = (b, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (req.headers['x-forms-key'] !== 'test-key') return json({ error: 'interdit' }, 403);
  if (u.pathname.endsWith('/schema')) return json({ tables: Object.entries(data).map(([name]) => ({ name, fields: Object.entries(selections[name] || {}).map(([name, choices]) => ({ name, type: 'singleSelect', choices })) })) });
  if (u.pathname.endsWith('/read')) {
    let records = data[u.searchParams.get('table')] || [];
    const formula = u.searchParams.get('formula') || '';
    if (formula.includes('RECORD_ID()')) { const recId = formula.match(/rec[A-Za-z0-9]{14}/)?.[0]; records = records.filter(r => r.id === recId); }
    return json({ records });
  }
  if (u.pathname.endsWith('/write')) {
    let raw = ''; for await (const chunk of req) raw += chunk;
    const b = JSON.parse(raw); writes++;
    const records = b.records.map(r => {
      const old = (data[b.table] || []).find(x => x.id === r.id);
      const rec = { ...(old || { id: id(`new${writes}`) }), ...r.fields };
      if (old) Object.assign(old, rec); else (data[b.table] ||= []).push(rec);
      const { id: recordId, ...fields } = rec; return { id: recordId, fields };
    });
    return json({ records });
  }
  return json({ ok: true });
});
await new Promise(r => mock.listen(upstream, '127.0.0.1', r));
const app = spawn(process.execPath, ['dist/server/entry.mjs'], { cwd: resolve('.'), env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), N8N_URL: `http://127.0.0.1:${upstream}`, N8N_FORMS_KEY: 'test-key', SESSION_SECRET: secret, HISTORY_DIR: historyDir }, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = ''; app.stdout.on('data', c => logs += c); app.stderr.on('data', c => logs += c);
const cookie = role => {
  const user = users.find(u => u['Rôle'] === role);
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600, u: { id: user.id, email: user.Email, nom: user.Nom, role } })).toString('base64url');
  return 'adm_session=' + payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url');
};
const call = (role, route, body) => fetch(base + route, { headers: { Cookie: cookie(role), Origin: base, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }) });
// Capture recadrée sur le contenu réel : évite les grandes zones vides dans les PDF.
const shot = async (page, path, maxHeight = 760) => {
  const box = await page.locator('main').boundingBox();
  const height = Math.min(maxHeight, Math.max(420, (box?.y ?? 64) + (box?.height ?? 600) + 20));
  await page.screenshot({ path, clip: { x: 0, y: 0, width: page.viewportSize().width, height } });
};
let browser;
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/admin/login')).ok) break; } catch {}
    if (i === 79) throw new Error('Serveur non démarré : ' + logs);
    await new Promise(r => setTimeout(r, 250));
  }
  for (const role of roles) {
    const privileged = role === 'super_admin' || role === 'admin';
    assert.equal((await call(role, '/api/admin/action', { type: 'inconnue' })).status, privileged ? 400 : 403);
    assert.equal((await call(role, '/api/admin/users')).status, role === 'super_admin' ? 200 : 403);
    if (!privileged) {
      for (const table of ['Clients', 'Séjour', 'Association_Logement']) {
        assert.equal((await call(role, '/api/admin/save', { table, id: id('stay1'), fields: { Nom: 'INTERDIT' } })).status, 403);
      }
      assert.equal((await call(role, '/api/admin/save', { table: 'Comptabilité', id: id('compta1'), fields: { 'Archivé': true } })).status, 403);
    }
    const response = await call(role, '/api/admin/data'); assert.equal(response.status, 200);
    const d = await response.json();
    if (['check_in', 'comptable'].includes(role)) {
      assert.deepEqual(d.tables.Prospects, []); assert.deepEqual(d.tables.Contact, []); assert.equal(d.tables.Clients[0].Email, undefined); assert.deepEqual(d.tables.Staff, []);
    } else {
      assert.ok(d.tables.Contact.some(c => c.id === id('contactalice')), 'Contact accessible aux profils non finance');
    }
  }
  assert.equal((await call('staff', '/api/admin/save', { table: 'Contact', id: id('contactlegacy'), fields: { 'Notes relance': 'interdit' } })).status, 403);
  const contactOp = await call('admin', '/api/admin/save', { table: 'Contact', id: id('contactlegacy'), fields: { 'Notes relance': 'test' } });
  assert.equal(contactOp.status, 200); const contactJson = await contactOp.json();
  assert.equal((await call('admin', '/api/admin/undo', { operationId: contactJson.operationId })).status, 200);
  assert.equal((await call('check_in', '/api/admin/save', { table: 'Comptabilité', fields: { Date_solde: '2027-01-01' } })).status, 403);
  assert.equal((await call('check_in', '/api/admin/save', { table: 'Comptabilité', id: id('compta1'), fields: { Date_solde: '2027-01-01', 'Tarif individuel': 0 } })).status, 403);
  const changed = await call('check_in', '/api/admin/save', { table: 'Comptabilité', id: id('compta1'), fields: { Date_solde: '2027-01-01', Type_solde: 'CASH' } });
  assert.equal(changed.status, 200); const operation = await changed.json();
  assert.equal((await call('staff', '/api/admin/undo', { operationId: operation.operationId })).status, 403);
  assert.equal((await call('check_in', '/api/admin/undo', { operationId: operation.operationId })).status, 200);
  const op2 = await (await call('comptable', '/api/admin/save', { table: 'Comptabilité', id: id('compta1'), fields: { Type_solde: 'VIREMENT' } })).json();
  data['Comptabilité'][0].Type_solde = 'CB';
  assert.equal((await call('comptable', '/api/admin/undo', { operationId: op2.operationId })).status, 409);
  const adminCookie = cookie('admin'); users[1]['Rôle'] = 'staff';
  assert.equal((await fetch(base + '/api/admin/action', { method: 'POST', headers: { Cookie: adminCookie, Origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'tableaux' }) })).status, 403);
  users[1]['Rôle'] = 'admin';
  assert.equal((await call('super_admin', '/api/admin/users', { id: users[0].id, fields: { Actif: false } })).status, 409);
  console.log('API : cinq profils, restrictions par champ, annulation, conflit et révocation de rôle vérifiés.');
  browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true });
  await mkdir('docs/images', { recursive: true });
  for (const role of roles) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await context.addCookies([{ name: 'adm_session', value: cookie(role).split('=')[1], url: base }]);
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/admin'); await page.getByPlaceholder('Chef de groupe, participant ou statut…').waitFor();
    if (role === 'admin') {
      await shot(page, 'docs/images/saison.png', 600);
      // Un seul guide distinct, bien que deux personnes soient liées à ce guide.
      const row = page.locator('tbody tr').filter({ hasText: 'Alice DUPONT' });
      assert.equal(await row.locator('td').nth(10).innerText(), '1');
      await page.getByPlaceholder('Chef de groupe, participant ou statut…').fill('DUPONT');
      assert.equal(await page.locator('tbody tr').count(), 1);
      await page.getByPlaceholder('Chef de groupe, participant ou statut…').fill('');
      await page.getByRole('button', { name: /^Contacts/ }).click();
      await page.getByPlaceholder('Nom, email, téléphone, ville, ID…').waitFor();
      await shot(page, 'docs/images/contacts.png', 900);
      await page.getByPlaceholder('Nom, email, téléphone, ville, ID…').fill('ROBERT');
      assert.equal(await page.getByText('Chloé ROBERT', { exact: true }).count(), 1);
      await page.getByPlaceholder('Nom, email, téléphone, ville, ID…').fill('');
      await page.getByRole('button', { name: 'Saison', exact: true }).click();
      await page.getByRole('button', { name: /Chef de groupe/ }).click();
      await row.click(); await page.getByRole('button', { name: 'Enregistrer le séjour', exact: true }).waitFor();
      await page.screenshot({ path: 'docs/images/sejour.png', fullPage: true });
      const before = writes;
      await page.getByRole('button', { name: 'Enregistrer le séjour', exact: true }).click();
      await page.locator('dialog').waitFor();
      const box = await page.locator('dialog').boundingBox();
      const viewport = page.viewportSize();
      assert.ok(box && viewport && Math.abs(box.x + box.width / 2 - viewport.width / 2) < 2, 'Modale non centrée horizontalement');
      assert.ok(box && viewport && Math.abs(box.y + box.height / 2 - viewport.height / 2) < 2, 'Modale non centrée verticalement');
      await page.screenshot({ path: 'docs/images/confirmation.png' });
      await page.locator('dialog').getByRole('button', { name: 'Annuler', exact: true }).click();
      assert.equal(writes, before, 'Annuler ne doit pas écrire');
      await page.getByRole('button', { name: 'Compta & suivi', exact: true }).first().click();
      assert.equal(await page.getByText('Solde · type', { exact: true }).count(), 1);
    }
    if (role === 'staff') {
      assert.equal(await page.getByRole('button', { name: '+ Séjour', exact: true }).count(), 0);
      await page.getByRole('button', { name: /^Contacts/ }).click();
      await page.getByPlaceholder('Nom, email, téléphone, ville, ID…').waitFor();
      assert.equal(await page.getByRole('button', { name: 'Convertir en séjour', exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Saison', exact: true }).click();
      await page.locator('tbody tr').first().click();
      await page.getByRole('button', { name: 'Compta & suivi', exact: true }).first().click();
      assert.equal(await page.locator('input:not(:disabled),select:not(:disabled),textarea:not(:disabled)').count(), 1); // sélecteur d'année uniquement
      assert.equal(await page.getByRole('button', { name: 'Signature', exact: true }).count(), 0);
    }
    if (['check_in', 'comptable'].includes(role)) {
      assert.equal(await page.getByRole('button', { name: 'Clients', exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: /^Contacts/ }).count(), 0);
      await page.locator('tbody tr').first().click();
      await page.getByRole('heading', { name: 'Suivi par client', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: /Supprimer|Signature|Enregistrer le séjour/ }).count(), 0);
      if (role === 'check_in') {
        assert.equal(await page.locator('input').count(), 1); assert.equal(await page.locator('select').count(), 2); // année et type de solde
        assert.ok((await page.locator('select').nth(1).locator('option').allTextContents()).includes('CASH'));
        await shot(page, 'docs/images/check-in.png', 780);
      }
      assert.equal((await call(role, '/admin/docs/n8n.pdf')).status, 403);
    }
    if (role === 'super_admin') {
      await page.getByRole('button', { name: 'Utilisateurs', exact: true }).click();
      await page.getByRole('button', { name: 'Nouveau / annuler la saisie', exact: true }).waitFor();
      await shot(page, 'docs/images/utilisateurs.png', 900);
    }
    assert.deepEqual(errors, [], `Erreur JS pour ${role}`); await context.close();
  }
  const pdf = await call('admin', '/admin/docs/application.pdf');
  assert.equal(pdf.status, 200);
  assert.equal((await pdf.text()).slice(0, 5), '%PDF-');
  assert.equal((await call('admin', '/admin/docs/n8n.pdf')).status, 403);
  assert.equal((await call('super_admin', '/admin/docs/n8n.pdf')).status, 200);
  const doc = await call('admin', '/admin/documentation');
  assert.equal(doc.status, 200);
  assert.ok((await doc.text()).includes('/admin/docs/application.pdf'));
  console.log('Documentation : pages et PDF servis, guide technique réservé au super admin.');
  console.log('Navigateur : recherche, tri, guide distinct, lecture staff, champs check-in, modale et captures vérifiés.');
} finally {
  if (browser) await browser.close(); app.kill(); await new Promise(r => mock.close(r)); await rm(historyDir, { recursive: true, force: true });
}
