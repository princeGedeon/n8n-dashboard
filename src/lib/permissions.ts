// Politique partagée navigateur/serveur. Un rôle inconnu n'accorde aucun droit.
export const ROLES = ['super_admin', 'admin', 'staff', 'check_in', 'comptable'] as const;
export const roleLabel: Record<string, string> = {
  super_admin: 'Super admin', admin: 'Admin', staff: 'Staff (lecture)', check_in: 'Check-in', comptable: 'Comptable',
};
// Airtable refuse la modification des choix d'un singleSelect existant via son API :
// le rôle est donc lu dans « Accès » (5 choix), avec repli sur l'ancien champ « Rôle ».
export const roleOf = (u: Record<string, unknown>) => String(u['Accès'] || u['Rôle'] || '').trim();
export const isManager = (role?: string) => role === 'admin' || role === 'super_admin';
export const isFinance = (role?: string) => role === 'check_in' || role === 'comptable';
export const PAYMENT_FIELDS = ['Date_solde', 'Type_solde'];
export const ACCOUNTING_FIELDS = [
  'Formule', 'Type', 'Tarif individuel', 'Date_acompte 1', 'Type_acompte 1', 'Date_acompte 2', 'Type_acompte 2',
  'Date_solde', 'Type_solde', 'Mail confirmation', 'Contrat envoyé', 'Contrat signé', 'Email tic tac',
];
export function canSave(role: string | undefined, table: string, id: string, fields: string[]): boolean {
  if (!fields.length || table === 'Utilisateurs') return false; // route dédiée réservée au super admin
  if (isManager(role)) return true;
  if (!id || table !== 'Comptabilité') return false;
  const allowed = role === 'check_in' ? PAYMENT_FIELDS : role === 'comptable' ? ACCOUNTING_FIELDS : [];
  return fields.every(f => allowed.includes(f));
}
