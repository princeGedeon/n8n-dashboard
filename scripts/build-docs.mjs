// Génère les deux guides PDF à partir de HTML local et des captures de scripts/test-access.mjs.
// Aucune donnée réelle : les captures utilisent des fixtures fictives.
import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve('.');
const images = join(root, 'docs', 'images');
const out = join(root, 'docs');
const browserPath = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].filter(p => p && existsSync(p))[0];
if (!browserPath) throw new Error('Navigateur introuvable : définir BROWSER_PATH vers Chrome, Edge ou Chromium.');
const img = (name, caption) => {
  const file = join(images, name);
  if (!existsSync(file)) return '<p class="missing">Capture absente : exécuter d’abord <code>node scripts/test-access.mjs</code>.</p>';
  return `<figure><img src="data:image/png;base64,${readFileSync(file).toString('base64')}" alt=""><figcaption>${caption ?? name.replace('.png', '')} · données de démonstration</figcaption></figure>`;
};

const css = `
  @page { size: A4; margin: 18mm 18mm 20mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #1c2a25; font-size: 10pt; line-height: 1.55; margin: 0; }
  h1, h2 { font-family: "Iowan Old Style", "Palatino Linotype", Georgia, serif; font-weight: 600; color: #173a2c; letter-spacing: -0.01em; }
  h1 { font-size: 28pt; line-height: 1.08; margin: 0 0 5mm; }
  h2 { font-size: 15.5pt; margin: 10mm 0 3mm; padding-bottom: 2mm; border-bottom: 1px solid #d8d2c4; page-break-after: avoid; }
  h3 { font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.07em; color: #7a6647; margin: 6mm 0 2mm; page-break-after: avoid; }
  p, li { margin: 1.6mm 0; }
  ul, ol { padding-left: 5mm; }
  strong { color: #173a2c; }
  code { background: #f1eee6; color: #4a3f2d; padding: 0.2mm 1.1mm; border-radius: 2px; font-size: 8.8pt; }
  pre { background: #1c2a25; color: #f3f0e6; padding: 3.5mm 4mm; border-radius: 2px; font-size: 8.2pt; line-height: 1.5; white-space: pre-wrap; page-break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; margin: 3mm 0 5mm; font-size: 8.8pt; page-break-inside: avoid; }
  th { border-bottom: 1.5px solid #1c2a25; padding: 2mm; text-align: left; vertical-align: bottom; text-transform: uppercase; letter-spacing: 0.06em; font-size: 7.4pt; color: #4b5a52; font-weight: 600; }
  td { border-bottom: 1px solid #e3ded2; padding: 2mm; text-align: left; vertical-align: top; }
  tr:last-child td { border-bottom: 1px solid #c9c2b2; }
  figure { margin: 3mm 0 6mm; page-break-inside: avoid; }
  img { width: 100%; border: 1px solid #d8d2c4; border-radius: 2px; }
  figcaption { font-size: 7.8pt; color: #6d7a72; margin-top: 1.2mm; font-style: italic; }
  .cover { min-height: 238mm; display: flex; flex-direction: column; justify-content: center; border-top: 7mm solid #1f4d3a; padding-top: 12mm; page-break-after: always; }
  .kicker { text-transform: uppercase; letter-spacing: 0.2em; font-size: 7.8pt; color: #8a6a3b; margin: 0 0 5mm; }
  .lead { font-size: 12.5pt; line-height: 1.5; color: #3d4b44; max-width: 132mm; margin: 0; }
  .rule { width: 22mm; height: 2px; background: #b08d57; margin: 9mm 0; }
  .cover .meta { border-top: 1px solid #d8d2c4; padding-top: 4mm; margin-top: 12mm; color: #6d7a72; font-size: 8.6pt; max-width: 140mm; }
  .note, .danger, .ok { background: none; border-left: 3px solid; padding: 2mm 0 2mm 4mm; margin: 3mm 0; page-break-inside: avoid; }
  .note { border-color: #b08d57; }
  .danger { border-color: #a33b32; }
  .ok { border-color: #1f4d3a; }
  .toc { columns: 2; column-gap: 10mm; padding-left: 5mm; }
  .toc li { margin: 1.3mm 0; break-inside: avoid; }
  .page-break { page-break-before: always; }
  .small { font-size: 8.2pt; color: #6d7a72; }
  .missing { color: #a33b32; font-style: italic; }
`;

const rolesTable = `
<table>
  <tr><th>Profil</th><th>Voit</th><th>Peut modifier</th><th>Ne peut pas</th></tr>
  <tr><td><strong>Super admin</strong></td><td>Tout, y compris Utilisateurs et guide technique</td><td>Tout, plus la gestion des comptes</td><td>Rien de plus que l’admin sur les séjours</td></tr>
  <tr><td><strong>Admin</strong></td><td>Tout sauf Utilisateurs</td><td>Séjours, clients, contacts, attributions, comptabilité, envois, suppressions (archivage)</td><td>Créer ou modifier un compte</td></tr>
  <tr><td><strong>Staff</strong></td><td>Tout sauf Utilisateurs</td><td>Rien : lecture seule</td><td>Toute écriture, tout envoi, toute suppression</td></tr>
  <tr><td><strong>Check-in</strong></td><td>Liste des séjours et « Suivi par client » (compta réduite)</td><td>Uniquement <code>Date_solde</code> et <code>Type_solde</code></td><td>Le reste du séjour, les clients, les attributions, la signature, la suppression</td></tr>
  <tr><td><strong>Comptable</strong></td><td>Liste des séjours et « Suivi par client »</td><td>Compta et suivi : formule, tarif, acomptes, solde, mails et contrats</td><td>Les informations générales du séjour, la signature, la suppression, les clients</td></tr>
</table>`;

const application = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Guide application — Lapland</title><style>${css}</style></head><body>
<section class="cover">
  <p class="kicker">Lapland · Documentation utilisateur</p>
  <h1>Gérer les séjours,<br>les chambres et la comptabilité</h1>
  <p class="lead">Recherche et tri, droits par profil, lits et chambres, confirmations et annulations.</p>
  <div class="rule"></div>
  <p class="meta">Version du ${new Date().toLocaleDateString('fr-FR')} · Captures réalisées avec des données fictives.<br>
  Application web <code>/admin</code>. Ce guide ne contient aucun identifiant ni secret.</p>
</section>
<section class="page-break">
  <h2>Sommaire</h2>
  <ol class="toc">
    <li>Se connecter et comprendre son profil</li>
    <li>Tableau de bord de la saison : recherche et tri</li>
    <li>Lire les indicateurs : lits, chambres et guides</li>
    <li>Ouvrir un séjour et travailler par client</li>
    <li>Comptabilité, check-in et comptable</li>
    <li>Rechercher dans les contacts et convertir un prospect</li>
    <li>Confirmer, annuler et supprimer sans risque</li>
    <li>Gérer les utilisateurs (super admin)</li>
    <li>Bonnes pratiques et dépannage</li>
  </ol>
</section>

<h2>1. Se connecter et comprendre son profil</h2>
<p>Ouvrez <code>/admin</code>. La connexion se fait avec l’email et le mot de passe enregistrés dans la table Airtable <strong>Utilisateurs</strong>. Le mot de passe initial saisi par le super admin est accepté une seule fois, puis chiffré automatiquement.</p>
<p>Le rôle est relu dans Airtable à chaque requête : une désactivation ou un changement de rôle s’applique immédiatement, sans attendre la fin de la session. Le rôle est stocké dans le champ <strong>Rôle</strong> (5 choix).</p>
${rolesTable}
<div class="note"><strong>Important :</strong> masquer un bouton ne suffit pas. Les mêmes règles sont vérifiées côté serveur : une requête forgée avec un profil insuffisant est refusée (HTTP 403).</div>

<h2>2. Tableau de bord de la saison : recherche et tri</h2>
<p>La page d’accueil liste les séjours de l’année sélectionnée. Le champ <strong>Rechercher un dossier séjour</strong> filtre instantanément sur :</p>
<ul>
  <li>le nom du chef de groupe ;</li>
  <li>le nom des participants et accompagnants ;</li>
  <li>le statut du séjour.</li>
</ul>
<p>La recherche ignore les accents et la casse. Elle se combine avec l’année choisie et avec le tri.</p>
<p>Chaque en-tête de colonne est un bouton : un clic trie dans l’ordre croissant, un second clic inverse l’ordre. Cela fonctionne sur les dates, le chef de groupe, le nombre de personnes, le statut, les indicateurs compta et les montants. Le compteur sous le champ de recherche indique le nombre de dossiers affichés.</p>
${img('saison.png', 'Tableau de bord de la saison')}
<h3>Colonnes financières</h3>
<ul>
  <li><strong>CA</strong> : chiffre d’affaires du séjour.</li>
  <li><strong>TotalAcompte</strong> : acompte 1 + acompte 2, uniquement lorsque la date de l’acompte 2 est renseignée. Le solde reste suivi séparément dans « Suivi par client ».</li>
</ul>

<h2>3. Lire les indicateurs : lits, chambres et guides</h2>
<p>Trois indicateurs distincts remplacent l’ancien affichage ambigu « chambre » et « guides / pêcheurs » :</p>
<table>
  <tr><th>Indicateur</th><th>Signification</th><th>Exemple</th></tr>
  <tr><td><strong>Lits attribués</strong></td><td>Nombre de personnes du séjour ayant une attribution de logement active, sur le nombre total de personnes.</td><td><code>3/4</code> : il reste une personne à loger.</td></tr>
  <tr><td><strong>Chambres utilisées</strong></td><td>Nombre de logements distincts réellement utilisés par le séjour. Une chambre peut contenir plusieurs lits.</td><td><code>2</code> : deux chambres, même si elles totalisent cinq lits.</td></tr>
  <tr><td><strong>Guides assignés</strong></td><td>Nombre de guides distincts affectés au séjour, et non nombre de personnes guidées.</td><td><code>1</code> : un seul guide, même s’il accompagne plusieurs pêcheurs.</td></tr>
</table>
${img('sejour.png', 'Fiche séjour et suivi par client')}
<div class="ok">Un guide partagé par deux participants compte pour <strong>1</strong>. Deux chambres comptant plusieurs lits comptent pour <strong>2 chambres</strong>, mais le détail des lits reste visible dans les attributions.</div>

<h2>4. Ouvrir un séjour et travailler par client</h2>
<p>Cliquez sur une ligne du tableau pour ouvrir le séjour. La fiche contient :</p>
<ul>
  <li>les dates, le chef de groupe, les participants, les accompagnants, la formule et le statut ;</li>
  <li>les attributions de logement, de guide, de bateau et de matériel ;</li>
  <li>une ligne par client avec ses informations, ses trajets et son suivi compta.</li>
</ul>
<p>Chaque attribution est enregistrée après confirmation. Une chambre peut recevoir plusieurs lits. Le bouton <strong>Enregistrer le séjour</strong> reste nécessaire après l’ajout de personnes.</p>
<p>Le bouton <strong>Compta &amp; suivi</strong> ouvre les champs de la ligne Comptabilité du client : formule, type, tarif, acomptes, solde, mail de confirmation, contrat envoyé, contrat signé et email « tic tac ».</p>

<h2>5. Comptabilité, check-in et comptable</h2>
<h3>Profil check-in</h3>
<p>Le profil check-in n’ouvre que la liste des séjours et le détail « Suivi par client ». Deux champs sont modifiables :</p>
<ul>
  <li><code>Date_solde</code> : date de versement du solde ;</li>
  <li><code>Type_solde</code> : <code>CB</code>, <code>VIREMENT</code> ou <code>CASH</code>.</li>
</ul>
<p>Tout le reste est en lecture seule : informations générales du séjour, clients, attributions, acomptes, signature et suppression. Les dates sont validées au format AAAA-MM-JJ et le type de solde est contrôlé côté serveur.</p>
${img('check-in.png', 'Vue check-in : seuls les champs du solde sont actifs')}
<h3>Profil comptable</h3>
<p>Le profil comptable voit la liste des séjours et le détail « Suivi par client ». Il peut modifier la comptabilité et le suivi (formule, tarif, acomptes, solde, mails et contrats) mais pas les informations générales du séjour, ni les clients, ni les attributions. Il ne peut pas signer, envoyer un contrat, ni supprimer.</p>

<h2>6. Contacts : clients et prospects</h2>
<p>L’onglet <strong>Contacts</strong> lit la table Airtable <strong>Contact</strong>, qui contient à la fois les clients et les prospects. Il ne se limite donc pas aux demandes du formulaire : les anciens contacts importés et les clients déjà connus restent visibles et cherchables.</p>
${img('contacts.png', 'Onglet Contacts : recherche, filtres et conversion')}
<ul>
  <li>Recherche instantanée sur nom, prénom, email, téléphone, ville, code postal et identifiant.</li>
  <li>Filtres : tous, à traiter, prospects, clients, nouveau, en cours, converti, perdu, sans suivi.</li>
  <li>Le rapprochement avec le suivi <code>Prospects</code> et la fiche <code>Clients</code> se fait par l’ID Airtable du contact, puis par email pour les anciennes lignes.</li>
  <li><strong>Convertir en séjour</strong> retrouve ou crée la fiche client, pré-remplit le séjour, puis marque le contact comme client et le suivi comme converti.</li>
  <li>Le profil staff voit les contacts en lecture seule ; check-in et comptable n’y ont pas accès.</li>
</ul>
<div class="note">Un contact sans email ne peut pas être converti automatiquement : complétez l’email dans Airtable avant de créer la fiche client.</div>

<h2>7. Confirmer, annuler et supprimer sans risque</h2>
<p>Toute écriture passe par une boîte de dialogue avec deux choix : <strong>Annuler</strong> et <strong>Confirmer</strong>. Le bouton Annuler est sélectionné par défaut ; la touche Échap annule. La fenêtre rappelle la table concernée et un résumé des champs modifiés.</p>
${img('confirmation.png', 'Confirmation centrée avant écriture')}
<h3>Annuler une modification déjà enregistrée</h3>
<p>Après une modification, un bandeau « Modification enregistrée » propose <strong>Annuler cette opération</strong>. Les valeurs précédentes sont restaurées, à condition que personne n’ait modifié ces mêmes champs entre-temps. En cas de conflit, l’annulation est refusée : actualisez et comparez avant d’écraser la nouvelle version.</p>
<p>L’historique est conservé dans un dossier privé côté serveur (<code>HISTORY_DIR</code>, par défaut <code>.data/history</code>). Il ne contient ni mot de passe ni secret. Il doit être sauvegardé avec l’application.</p>
<h3>Suppression</h3>
<p>La suppression est un <strong>archivage réversible</strong> : aucune ligne Airtable n’est effacée. La ligne disparaît des écrans et des documents générés, et peut être restaurée par un administrateur dans Airtable en décochant <strong>Archivé</strong>.</p>
<div class="danger"><strong>Suppressions refusées automatiquement :</strong> un client encore lié à un séjour non archivé ; une comptabilité contenant un acompte, un solde ou un contrat signé. Archivez d’abord le séjour, ou corrigez la fiche concernée.</div>
<h3>Envois d’emails et signature</h3>
<p>L’envoi de contrats et la demande de signature sont confirmés avec le nombre de destinataires. Un email déjà parti ne peut pas être rappelé depuis l’application : la fenêtre le rappelle explicitement. L’annulation d’une signature se fait dans l’outil de signature, pas dans le dashboard.</p>

<h2>8. Gérer les utilisateurs (super admin)</h2>
<p>Le bouton <strong>Utilisateurs</strong> n’apparaît que pour le super admin. Il permet de créer un compte, changer son nom, son email, son rôle, son état actif et son mot de passe.</p>
${img('utilisateurs.png', 'Gestion des comptes (super admin)')}
<ul>
  <li>Un mot de passe fait au moins 12 caractères ; laisser le champ vide conserve le mot de passe actuel.</li>
  <li>Les comptes sont désactivés plutôt que supprimés.</li>
  <li>Le dernier super admin actif ne peut pas être désactivé ni rétrogradé.</li>
  <li>Un email ne peut être utilisé que par un seul compte.</li>
</ul>
<div class="note">Les cinq rôles — <code>super_admin</code>, <code>admin</code>, <code>staff</code>, <code>check_in</code> et <code>comptable</code> — sont stockés dans le champ <strong>Rôle</strong> de la table Utilisateurs.</div>

<h2>9. Bonnes pratiques et dépannage</h2>
<table>
  <tr><th>Situation</th><th>Que faire</th></tr>
  <tr><td>« Session expirée »</td><td>Reconnectez-vous. La session dure 12 heures.</td></tr>
  <tr><td>« Compte désactivé » ou « Rôle non autorisé »</td><td>Demandez au super admin de vérifier <strong>Actif</strong> et <strong>Rôle</strong> dans Utilisateurs.</td></tr>
  <tr><td>« Vérification des droits indisponible » (503)</td><td>Le service n8n ou Airtable ne répond pas. Réessayez ; si cela persiste, prévenez l’administrateur technique.</td></tr>
  <tr><td>« Les données ont changé depuis »</td><td>Quelqu’un a modifié les mêmes champs. Actualisez, comparez, puis recommencez si nécessaire.</td></tr>
  <tr><td>Une ligne a disparu</td><td>Elle a probablement été archivée. Un administrateur peut la restaurer dans Airtable en décochant <strong>Archivé</strong>.</td></tr>
  <tr><td>Le PDF technique est absent</td><td>Il est réservé au super admin et généré par <code>npm run docs</code>.</td></tr>
</table>
<p class="small">Ne communiquez jamais un mot de passe par email ou dans un document. En cas de doute, désactivez le compte et recréez un mot de passe depuis l’écran Utilisateurs.</p>
</body></html>`;

const technical = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Guide technique — Lapland</title><style>${css}</style></head><body>
<section class="cover">
  <p class="kicker">Lapland · Documentation technique</p>
  <h1>n8n, Airtable<br>et exploitation</h1>
  <p class="lead">Architecture, workflows, droits, déploiement, sécurité et maintenance.</p>
  <div class="rule"></div>
  <p class="meta">Version du ${new Date().toLocaleDateString('fr-FR')} · Aucun secret n’est imprimé dans ce document.<br>
  Les identifiants réels restent dans le fichier <code>.env</code> du serveur et dans le coffre de l’organisation.</p>
</section>
<section class="page-break">
  <h2>Sommaire</h2>
  <ol class="toc">
    <li>Architecture et flux de données</li>
    <li>Workflows n8n et identifiants</li>
    <li>Variables d’environnement</li>
    <li>Déploiement et sauvegardes</li>
    <li>Sécurité et matrice des droits</li>
    <li>Archivage et générateurs de documents</li>
    <li>Tests, diagnostic et runbook</li>
  </ol>
</section>

<h2>1. Architecture et flux de données</h2>
<pre>Navigateur (React/Astro)
   │  cookie de session signé (HMAC, 12 h)
   ▼
Astro SSR (Node standalone, port 4321)
   │  X-Forms-Key (serveur uniquement)
   ▼
n8n — workflow forms_api (webhooks /read /write /schema /login /notify)
   │  jeton Airtable côté n8n
   ▼
Airtable — base appIqnSsj9drQRUvT</pre>
<p>Le navigateur ne parle jamais directement à Airtable et ne reçoit jamais de jeton. Les webhooks n8n vérifient la clé <code>X-Forms-Key</code>, puis limitent les tables et les champs accessibles.</p>
<p>Les actions longues (tableaux Excel, contrats, envois) passent par des webhooks n8n dédiés, appelés uniquement par le serveur Astro après vérification du rôle.</p>

<h2>2. Workflows n8n et identifiants</h2>
<p>Instance : <a href="https://n8n.srv1004594.hstgr.cloud">n8n.srv1004594.hstgr.cloud</a>. Chaque nom ouvre directement le workflow correspondant.</p>
<table>
  <tr><th>Workflow</th><th>ID</th><th>État</th><th>Rôle</th></tr>
  <tr><td><a href="https://n8n.srv1004594.hstgr.cloud/workflow/kxhMKoct5mU2kjuG">suivi_saison</a></td><td><code>kxhMKoct5mU2kjuG</code></td><td>actif</td><td>Génération des tableaux Excel de la saison</td></tr>
  <tr><td><a href="https://n8n.srv1004594.hstgr.cloud/workflow/rGyhhOFhIiAzSRWU">forms_api</a></td><td><code>rGyhhOFhIiAzSRWU</code></td><td>actif</td><td>Lecture/écriture Airtable, schéma, connexion, notifications</td></tr>
  <tr><td><a href="https://n8n.srv1004594.hstgr.cloud/workflow/8BPvPPVKxdDTaDRz">mail_assistant</a></td><td><code>8BPvPPVKxdDTaDRz</code></td><td>inactif</td><td>Tri des emails entrants (Gmail → extracteur → switch)</td></tr>
  <tr><td><a href="https://n8n.srv1004594.hstgr.cloud/workflow/JvASHOn8OhVtWy4Y">sync_contacts</a></td><td><code>JvASHOn8OhVtWy4Y</code></td><td>inactif, mode test</td><td>Synchronisation des contacts ; ne traite que les nouveaux/modifiés par défaut</td></tr>
  <tr><td><a href="https://n8n.srv1004594.hstgr.cloud/workflow/s1SPTKvbs2YRKRgm">contrats_generator</a></td><td><code>s1SPTKvbs2YRKRgm</code></td><td>—</td><td>Préparation des contrats (docx + pdf)</td></tr>
</table>
<p>Les identifiants de workflows sont aussi centralisés dans <code>workflows/ids.json</code>. Les scripts de déploiement lisent ce fichier pour éviter les divergences.</p>
<div class="note">Les workflows <code>mail_assistant</code> et <code>sync_contacts</code> restent inactifs tant que leur recette métier n’est pas validée. <code>sync_contacts</code> ne doit jamais lancer une synchronisation complète sans déclenchement manuel explicite.</div>

<h2>3. Variables d’environnement</h2>
<table>
  <tr><th>Nom</th><th>Usage</th><th>Portée</th></tr>
  <tr><td><code>N8N_URL</code></td><td>URL de base n8n (sans slash final)</td><td>serveur</td></tr>
  <tr><td><code>N8N_FORMS_KEY</code></td><td>Clé partagée avec <code>forms_api</code></td><td>serveur</td></tr>
  <tr><td><code>N8N_API_KEY</code></td><td>API de gestion n8n (déploiement, diagnostic)</td><td>poste d’administration</td></tr>
  <tr><td><code>AIRTABLE_API_KEY</code></td><td>Jeton Airtable pour les scripts de schéma/lecture</td><td>poste d’administration</td></tr>
  <tr><td><code>SESSION_SECRET</code></td><td>Signature HMAC des cookies de session</td><td>serveur</td></tr>
  <tr><td><code>HISTORY_DIR</code></td><td>Dossier privé de l’historique annulable</td><td>serveur</td></tr>
</table>
<p class="small">Ne jamais committer <code>.env</code>. Le dépôt ignore <code>.env</code>, <code>.data/</code>, <code>node_modules/</code> et les sorties de build. Faites tourner <code>SESSION_SECRET</code> après un départ ou une fuite suspectée : toutes les sessions seront invalidées.</p>

<h2>4. Déploiement et sauvegardes</h2>
<h3>Docker</h3>
<pre>cd formulaires
cp .env.example .env      # renseigner les valeurs, puis :
docker compose up -d --build
docker compose logs -f</pre>
<p>Le volume <code>history</code> est monté sur <code>/app/.data</code>. Sans ce volume, l’historique d’annulation est perdu à chaque recréation du conteneur.</p>
<h3>systemd</h3>
<pre>sudo systemctl restart formulaires
sudo journalctl -u formulaires -n 100 --no-pager</pre>
<p>Le service tourne avec un utilisateur dédié. <code>HISTORY_DIR</code> doit pointer vers un dossier accessible en écriture par cet utilisateur, par exemple <code>/opt/lapland/formulaires/.data/history</code>.</p>
<h3>Sauvegardes</h3>
<ul>
  <li>Airtable : export ou copie de la base selon la politique de l’organisation.</li>
  <li>Serveur : <code>.env</code>, dossier <code>HISTORY_DIR</code>, éventuels certificats et configuration du reverse proxy.</li>
  <li>Les PDF de documentation ne contiennent aucun secret et peuvent être régénérés.</li>
</ul>

<h2>5. Sécurité et matrice des droits</h2>
<ul>
  <li><strong>Session</strong> : cookie <code>adm_session</code> HttpOnly, SameSite=Strict, signé en HMAC-SHA256, durée 12 h.</li>
  <li><strong>CSRF</strong> : toute requête non GET doit présenter une origine identique à l’hôte.</li>
  <li><strong>Anti-force brute</strong> : limitation par adresse IP sur la connexion.</li>
  <li><strong>Rôle relu à chaque requête</strong> dans Airtable : une révocation est immédiate.</li>
  <li><strong>Écritures</strong> : liste blanche de tables et de champs ; validation des dates et du type de solde (<code>VIREMENT</code>, <code>CB</code>, <code>CASH</code>) ; contrôle serveur du rôle.</li>
  <li><strong>Suppression</strong> : archivage uniquement, avec refus si des données liées ou des paiements existent.</li>
  <li><strong>Journal</strong> : valeurs avant/après, auteur, horodatage ; annulation refusée en cas de conflit.</li>
</ul>
<table>
  <tr><th>Capacité</th><th>super_admin</th><th>admin</th><th>staff</th><th>check_in</th><th>comptable</th></tr>
  <tr><td>Lire les séjours et la compta</td><td>oui</td><td>oui</td><td>oui</td><td>réduit</td><td>réduit</td></tr>
  <tr><td>Modifier un séjour / client</td><td>oui</td><td>oui</td><td>non</td><td>non</td><td>non</td></tr>
  <tr><td>Modifier la comptabilité</td><td>oui</td><td>oui</td><td>non</td><td>2 champs</td><td>oui</td></tr>
  <tr><td>Envois et signature</td><td>oui</td><td>oui</td><td>non</td><td>non</td><td>non</td></tr>
  <tr><td>Archiver</td><td>oui</td><td>oui</td><td>non</td><td>non</td><td>non</td></tr>
  <tr><td>Gérer les comptes</td><td>oui</td><td>non</td><td>non</td><td>non</td><td>non</td></tr>
</table>
<p>Les profils <code>check_in</code> et <code>comptable</code> ne reçoivent que les tables Clients (nom/prénom), Séjour (dates, groupe, statut) et Comptabilité. Les emails clients, contacts, prospects, staff, matériel et trajets ne sont pas chargés dans leur navigateur.</p>

<h2>6. Archivage et générateurs de documents</h2>
<p>Le champ booléen <strong>Archivé</strong> a été ajouté aux tables Clients, Prospects, Séjour, Comptabilité, Association_Logement, Association_Guides, Association_bateau, Association_Materiel et Trajet. L’API de données masque les lignes archivées.</p>
<p>Les générateurs <code>suivi_saison</code> et <code>contrats_generator</code> excluent désormais les lignes archivées avant de construire les documents. Le filtre est appliqué dans le code des nœuds, et non dans Airtable : aucune donnée n’est supprimée.</p>
<pre>.filter(j => j && j.id && !(j.fields || j)['Archivé'])</pre>
<p>Le script <code>workflows/setup_access.cjs</code> vérifie la présence des champs. Airtable n’autorise pas la suppression d’un champ par API : un champ de diagnostic temporaire peut rester à supprimer manuellement dans l’interface.</p>

<h2>7. Tests, diagnostic et runbook</h2>
<table>
  <tr><th>Symptôme</th><th>Vérification</th></tr>
  <tr><td>403 « Origine refusée »</td><td>Appel API sans en-tête <code>Origin</code>, ou reverse proxy qui réécrit l’hôte. Vérifier <code>X-Forwarded-Host</code>.</td></tr>
  <tr><td>403 « Compte désactivé »</td><td>Champ <strong>Actif</strong> ou rôle <strong>Rôle</strong> dans Utilisateurs.</td></tr>
  <tr><td>503 « Vérification des droits indisponible »</td><td>n8n ou Airtable indisponible, ou <code>N8N_FORMS_KEY</code> incorrecte.</td></tr>
  <tr><td>401 « Session expirée »</td><td>Cookie expiré, <code>SESSION_SECRET</code> changé ou horloge serveur décalée.</td></tr>
  <tr><td>Annulation refusée (409)</td><td>Les valeurs ont changé depuis l’opération. Recharger et comparer.</td></tr>
  <tr><td>PDF absent (503)</td><td>Exécuter <code>npm run docs</code> ; vérifier que <code>docs/</code> est présent dans l’image.</td></tr>
</table>
<h3>Commandes utiles</h3>
<pre>cd formulaires
npx tsc --noEmit                 # types
npm run build                    # build de production
node scripts/test-access.mjs     # 5 profils + navigateur, faux n8n local
npm run docs                     # régénère les deux PDF
node ../workflows/setup_access.cjs          # diagnostic de schéma
node ../workflows/setup_access.cjs --apply  # ajoute les champs manquants</pre>
<p>Les tests utilisent un faux n8n local et des données fictives : aucun email n’est envoyé, aucune ligne Airtable réelle n’est écrite. Les captures des PDF proviennent de ces fixtures.</p>
<div class="ok"><strong>Après un changement de rôle ou de code :</strong> relancer <code>tsc</code>, le build et <code>test-access.mjs</code>, puis vérifier la connexion réelle avec un compte de chaque profil. Les comptes existants ne sont ni supprimés ni recréés par le déploiement.</div>
</body></html>`;

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
try {
  for (const [name, html] of [['application', application], ['n8n', technical]]) {
    const page = await browser.newPage();
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: 'print' });
    await page.setContent(html, { waitUntil: 'load' });
    if (process.env.PREVIEW) {
      const { tmpdir } = await import('node:os');
      const preview = join(tmpdir(), `lapland-${name}.png`);
      await page.screenshot({ path: preview, fullPage: true });
      console.log(`aperçu ${name} : ${preview}`);
    }
    await page.pdf({
      path: join(out, `${name}.pdf`),
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="font-family:'Segoe UI',Arial,sans-serif;font-size:7px;color:#8a938d;width:100%;padding:2mm 18mm 0;display:flex;justify-content:space-between;border-top:1px solid #e3ded2">
        <span>Lapland · ${name === 'n8n' ? 'documentation technique' : 'guide utilisateur'}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      margin: { top: '18mm', bottom: '20mm', left: '18mm', right: '18mm' },
    });
    await page.close();
    const bytes = await readFile(join(out, `${name}.pdf`));
    console.log(`${name}.pdf : ${(bytes.length / 1024).toFixed(0)} Ko`);
  }
} finally {
  await browser.close();
}
