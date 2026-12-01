// Champs modifiables depuis le dashboard admin, par table (les champs calculés sont exclus)
export const WRITABLE: Record<string, string[]> = {
  Clients: [
    'Clé primaire (Nom + Prénom)', 'Nom', 'Prenom', 'Email', 'AutreEmail', 'Numéro de téléphone', 'Régime alimentaire',
    'Taille', 'Moucheur', 'Apporteur', 'Source', 'Address Line 1', 'Address Line 2', 'City', 'Postal Code', 'Country',
    'Company', 'Notes relance', "Date d'entrée (Client)",
  ],
  'Séjour': [
    'Date de début', 'Date de fin', 'Logement principal', 'Chef de groupe', 'Participants (Séjour)',
    'Accompagnants (Séjour)', 'Nombre de pêcheurs', 'Formule', 'Status', 'Brief attentes', 'Remarques',
    'Pourcentage_acompte_annee',
  ],
  'Comptabilité': [
    'Client', 'ID_Séjour', 'Formule', 'Type', 'Tarif individuel', 'Date_acompte 1', 'Type_acompte 1',
    'Date_acompte 2', 'Type_acompte 2', 'Date_solde', 'Type_solde', 'Mail confirmation', 'Contrat envoyé',
    'Contrat signé', 'Email tic tac', 'Numéro de facture', 'Date de facture',
    'Signature prestataire', 'Signature environnement', 'Message signature', 'Apposer signature bailleur',
  ],
  Association_Logement: ['ID_Séjour', 'Clients', 'Logement', 'Statut', 'Date de création'],
  Association_Guides: ['ID_Séjour', 'Client', 'Guide', 'Statut', 'Commentaires', "Date d'association"],
  Association_bateau: ['ID_Séjour', 'Clients', 'Bateau', 'Statut', 'Date de création'],
  Association_Materiel: [
    'ID_Séjour', 'Clients ( Séjour)', 'Materiel', 'Statut', 'Tarif', 'Deposit', 'Type de paiement',
    'Date_de_paiement', 'Commentaire', "Date d'association",
  ],
  Trajet: [
    'Date du trajet départ', 'Date du trajet arrivée', 'Aéroport de départ/arrivée', 'Chauffeurs / Staff', 'Clients',
    'Séjour', 'Remarques', 'Véhicules utilisés',
  ],
  Prospects: ['Statut prospect', 'Traité par', 'Séjour créé', 'Notes relance', 'Commentaire qualification (Prospect)'],
  Contact: ['Statut', 'AnneeStatut', 'Notes relance', 'Ne vient pas car'],
};

// Suppression réversible : aucune ligne Airtable n'est effacée.
for (const [table, fields] of Object.entries(WRITABLE)) if (table !== 'Contact') fields.push('Archivé');

// Tables avec les champs « Créé par » / « Modifié par » / « Date modification » remplis automatiquement
export const AUDITED = new Set([...Object.keys(WRITABLE), 'Contact']);

// Champs Prospects envoyés au navigateur
export const PROSPECT_FIELDS = [
  'Clé primaire (Nom + Prénom)', 'Nom', 'Prenom', 'Email', 'Numéro de téléphone', 'Régime alimentaire', 'Taille', 'Moucheur',
  'Address Line 1', 'Postal Code', 'City', 'Country', 'Source', 'Formule du séjour', 'Nombre de pêcheurs', 'nbreAccompagnant',
  'Période souhaitée', 'Date début souhaitée', 'Date fin souhaitée', 'Statut prospect', 'Brief attentes', 'Vols', 'Traité par',
  'Contact ID', 'Séjour créé', "Date d'entrée (Prospect)", 'Créé par', 'Notes relance',
];

// Champs Clients envoyés au navigateur (évite de transférer les 64 colonnes)
export const CLIENT_FIELDS = [
  'Clé primaire (Nom + Prénom)', 'Nom', 'Prenom', 'Email', 'AutreEmail', 'Numéro de téléphone', 'Régime alimentaire',
  'Taille', 'Moucheur', 'Apporteur', 'Source', 'Address Line 1', 'Address Line 2', 'City', 'Postal Code', 'Country',
  'Company', 'Notes relance', "Date d'entrée (Client)", 'Créé par', 'Modifié par',
];

// Champs Contact envoyés au navigateur : identité, recherche et suivi léger.
export const CONTACT_FIELDS = [
  'Clé primaire (Nom + Prénom)', 'Nom', 'Prenom', 'Email', 'AutreEmail', 'Numéro de téléphone', 'Statut', 'AnneeStatut',
  'Régime alimentaire', 'Taille', 'Moucheur', 'Address Line 1', 'Address Line 2', 'Postal Code', 'City', 'Country',
  'Source', 'Formule du séjour', 'Nombre de pêcheurs', 'nbreAccompagnant', 'Période souhaitée', 'Notes relance',
  'Ne vient pas car', 'ID Contact', 'Créé par', 'Date modification',
];

export const ADMIN_TABLES = [
  'Contact', 'Clients', 'Séjour', 'Comptabilité', 'Logement', 'Association_Logement', 'Staff', 'Association_Guides', 'Bateau',
  'Association_bateau', 'Materiel', 'Association_Materiel', 'Trajet', 'Prospects',
] as const;

export const primaryKey = (nom: unknown, prenom: unknown) =>
  [String(nom ?? '').trim().toUpperCase(), String(prenom ?? '').trim()].filter(Boolean).join(' ');
