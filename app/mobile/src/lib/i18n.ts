// Texts of the app in English and French. A key missing in one language is a type error.
import { ApiError } from './api';

const en = {
  // Shared
  back: 'Back',
  change: 'Change',
  cancel: 'Cancel',
  save: 'Save',
  email: 'Email',
  username: 'Username',
  password: 'Password',
  or: 'or',
  unknownError: 'Something went wrong.',
  unreachable: 'Could not reach the server at {url}.',
  serverError: 'Server error ({status}).',
  // Login and registration
  loginSubtitle: 'Log in to your account',
  logIn: 'Log in',
  continueWith: 'Continue with {provider}',
  noAccount: 'No account yet? Sign up',
  serverSettings: 'Server settings',
  registerSubtitle: 'Create your account',
  signUp: 'Sign up',
  haveAccount: 'Already have an account? Log in',
  checkEmails: 'Open the link sent to {email} to confirm your address, then log in.',
  signingIn: 'Signing you in…',
  invalidOAuth: 'Invalid OAuth response.',
  backToLogin: 'Back to login',
  // Server address
  serverAddress: 'Server address',
  serverHint: 'Address of the AREA application server the app talks to.',
  testConnection: 'Test connection',
  serverReachable: 'Server reachable',
  serverSilent: 'No answer from this address',
  serverSaved: 'Server address changed.',
  newServerAddress: 'New address',
  resetDefault: 'Use the default address',
  // Home
  home: 'Home',
  activeOne: '1 workflow on out of {total}',
  activeMany: '{count} workflows on out of {total}',
  lastExecutions: 'Latest executions',
  noActivity: 'Nothing yet. An execution appears here as soon as a workflow is triggered.',
  // Workflows
  workflows: 'Workflows',
  workflowsHint:
    'Enabled workflows run automatically. Events that occur while a workflow is paused are not replayed when it is re-enabled.',
  workflowsNote:
    'Automatic checks can take up to a minute. For GitHub, only issues opened after the workflow is created trigger it.',
  noWorkflow: 'No workflow yet. Build one from the web client, then pull down to refresh.',
  noTrigger: 'no trigger',
  summaryOne: '{trigger}, then 1 reaction',
  summaryMany: '{trigger}, then {count} reactions',
  enabled: 'Enabled',
  disabled: 'Disabled',
  enableName: 'Enable {name}',
  disableName: 'Disable {name}',
  delete: 'Delete',
  deleteName: 'Delete {name}',
  deleteHint: 'The workflow and its history will be deleted for good.',
  deleteWorkflow: 'Delete the workflow',
  loadingHistory: 'Loading history…',
  hideHistory: 'Hide history',
  refreshHistory: 'Refresh history',
  showHistory: 'Show execution history',
  noExecution: 'No executions yet.',
  execution: 'Execution #{id}',
  inputs: 'Inputs',
  outputs: 'Outputs',
  running: 'running',
  succeeded: 'succeeded',
  failed: 'failed',
  // Settings
  settings: 'Settings',
  previewAction: 'When an issue is opened',
  previewReaction: 'Post a comment on it',
  appearance: 'Theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeSystem: 'System',
  textSize: 'Text size',
  sizeSmall: 'Small',
  sizeMedium: 'Medium',
  sizeLarge: 'Large',
  language: 'Language',
  account: 'Account',
  accountLoading: 'Your account could not be loaded. Check the server address.',
  services: 'Services',
  noService: 'No service to connect yet.',
  connected: 'Connected',
  notConnected: 'Not connected',
  connect: 'Connect',
  disconnect: 'Disconnect',
  connectHint:
    'Your workflows will act with your {service} account. {service} shows you what you allow before you accept.',
  connectName: 'Continue on {service}',
  disconnectHint:
    'AREA will lose access to your {service} account. The workflows that use it will stop working until you connect it again.',
  disconnectName: 'Disconnect {service}',
  disconnectedName: '{service} is disconnected.',
  connecting: 'Connecting {service}…',
  oauthRefused: 'The access was not granted.',
  backToSettings: 'Back to settings',
  connection: 'Connection',
  newUsername: 'New username',
  changeUsername: 'Change username',
  usernameChanged: 'Username changed.',
  newEmail: 'New email',
  currentPassword: 'Current password',
  newPassword: 'New password',
  sendLink: 'Send the confirmation link',
  changePassword: 'Change password',
  emailSent: 'Open the link sent to {email}. Your address changes once the link is opened.',
  passwordChanged: 'Password changed. Your other devices are logged out.',
  noPassword: 'You log in with Google or GitHub as {email}. Change your email and password there.',
  myData: 'My data',
  export: 'Export',
  exportHint:
    'A JSON file with your account, your connected services, your workflows and their history. No password inside.',
  chooseFolder: 'Choose a folder',
  exported: 'The file is saved in the folder you chose.',
  exportFailed: 'The file could not be saved. Check the connection, or choose another folder.',
  deleteAccount: 'Delete my account',
  deleteAccountHint:
    'Your account, your workflows and their history are deleted for good, and AREA loses access to your services. Export your data first if you want to keep it.',
  confirmEmail: 'Type {email} to confirm',
  deleteForever: 'Delete for good',
  logOut: 'Log out',
};

export type TextKey = keyof typeof en;

const fr: Record<TextKey, string> = {
  back: 'Retour',
  change: 'Modifier',
  cancel: 'Annuler',
  save: 'Enregistrer',
  email: 'Email',
  username: 'Pseudo',
  password: 'Mot de passe',
  or: 'ou',
  unknownError: 'Une erreur est survenue.',
  unreachable: 'Impossible de joindre le serveur à l’adresse {url}.',
  serverError: 'Erreur du serveur ({status}).',
  loginSubtitle: 'Connecte-toi à ton compte',
  logIn: 'Se connecter',
  continueWith: 'Continuer avec {provider}',
  noAccount: 'Pas encore de compte ? Inscris-toi',
  serverSettings: 'Adresse du serveur',
  registerSubtitle: 'Crée ton compte',
  signUp: 'S’inscrire',
  haveAccount: 'Déjà un compte ? Connecte-toi',
  checkEmails: 'Ouvre le lien envoyé à {email} pour confirmer ton adresse, puis connecte-toi.',
  signingIn: 'Connexion en cours…',
  invalidOAuth: 'Réponse OAuth invalide.',
  backToLogin: 'Retour à la connexion',
  serverAddress: 'Adresse du serveur',
  serverHint: 'Adresse du serveur AREA utilisé par l’application.',
  testConnection: 'Tester la connexion',
  serverReachable: 'Le serveur répond',
  serverSilent: 'Aucune réponse à cette adresse',
  serverSaved: 'Adresse du serveur modifiée.',
  newServerAddress: 'Nouvelle adresse',
  resetDefault: 'Utiliser l’adresse par défaut',
  home: 'Accueil',
  activeOne: '1 workflow activé sur {total}',
  activeMany: '{count} workflows activés sur {total}',
  lastExecutions: 'Dernières exécutions',
  noActivity: 'Rien pour l’instant. Une exécution apparaît ici dès qu’un workflow se déclenche.',
  workflows: 'Workflows',
  workflowsHint:
    'Les workflows activés s’exécutent tout seuls. Les événements arrivés pendant une pause ne sont pas rejoués à la réactivation.',
  workflowsNote:
    'La vérification peut prendre jusqu’à une minute. Pour GitHub, seules les issues ouvertes après la création du workflow le déclenchent.',
  noWorkflow: 'Aucun workflow. Crée-en un depuis le site, puis tire vers le bas pour actualiser.',
  noTrigger: 'aucun déclencheur',
  summaryOne: '{trigger}, puis 1 réaction',
  summaryMany: '{trigger}, puis {count} réactions',
  enabled: 'Activé',
  disabled: 'Désactivé',
  enableName: 'Activer {name}',
  disableName: 'Désactiver {name}',
  delete: 'Supprimer',
  deleteName: 'Supprimer {name}',
  deleteHint: 'Le workflow et son historique seront supprimés définitivement.',
  deleteWorkflow: 'Supprimer le workflow',
  loadingHistory: 'Chargement de l’historique…',
  hideHistory: 'Masquer l’historique',
  refreshHistory: 'Actualiser l’historique',
  showHistory: 'Voir l’historique des exécutions',
  noExecution: 'Aucune exécution.',
  execution: 'Exécution n° {id}',
  inputs: 'Entrées',
  outputs: 'Sorties',
  running: 'en cours',
  succeeded: 'réussie',
  failed: 'échouée',
  settings: 'Paramètres',
  previewAction: 'Quand une issue est ouverte',
  previewReaction: 'Y publier un commentaire',
  appearance: 'Thème',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  themeSystem: 'Système',
  textSize: 'Taille du texte',
  sizeSmall: 'Petite',
  sizeMedium: 'Moyenne',
  sizeLarge: 'Grande',
  language: 'Langue',
  account: 'Compte',
  accountLoading: 'Impossible de charger ton compte. Vérifie l’adresse du serveur.',
  services: 'Services',
  noService: 'Aucun service à connecter pour l’instant.',
  connected: 'Connecté',
  notConnected: 'Non connecté',
  connect: 'Connecter',
  disconnect: 'Déconnecter',
  connectHint:
    'Tes workflows agiront avec ton compte {service}. {service} te montre ce que tu autorises avant que tu acceptes.',
  connectName: 'Continuer sur {service}',
  disconnectHint:
    'AREA n’aura plus accès à ton compte {service}. Les workflows qui l’utilisent ne marcheront plus tant que tu ne le reconnectes pas.',
  disconnectName: 'Déconnecter {service}',
  disconnectedName: '{service} est déconnecté.',
  connecting: 'Connexion de {service}…',
  oauthRefused: 'L’accès n’a pas été accordé.',
  backToSettings: 'Retour aux paramètres',
  connection: 'Connexion',
  newUsername: 'Nouveau pseudo',
  changeUsername: 'Changer le pseudo',
  usernameChanged: 'Pseudo modifié.',
  newEmail: 'Nouvel email',
  currentPassword: 'Mot de passe actuel',
  newPassword: 'Nouveau mot de passe',
  sendLink: 'Envoyer le lien de confirmation',
  changePassword: 'Changer le mot de passe',
  emailSent: 'Ouvre le lien envoyé à {email}. Ton adresse change une fois le lien ouvert.',
  passwordChanged: 'Mot de passe changé. Tes autres appareils sont déconnectés.',
  noPassword:
    'Tu te connectes avec Google ou GitHub, avec {email}. Change ton email et ton mot de passe là-bas.',
  myData: 'Mes données',
  export: 'Exporter',
  exportHint:
    'Un fichier JSON avec ton compte, tes services connectés, tes workflows et leur historique. Aucun mot de passe dedans.',
  chooseFolder: 'Choisir un dossier',
  exported: 'Le fichier est enregistré dans le dossier choisi.',
  exportFailed: 'Le fichier n’a pas pu être enregistré. Vérifie la connexion, ou choisis un autre dossier.',
  deleteAccount: 'Supprimer mon compte',
  deleteAccountHint:
    'Ton compte, tes workflows et leur historique sont supprimés définitivement, et AREA n’a plus accès à tes services. Exporte tes données avant si tu veux les garder.',
  confirmEmail: 'Écris {email} pour confirmer',
  deleteForever: 'Supprimer définitivement',
  logOut: 'Se déconnecter',
};

export type Language = 'en' | 'fr';
export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;

const texts: Record<Language, Record<TextKey, string>> = { en, fr };

export function translator(language: Language): Translate {
  return (key, values = {}) =>
    texts[language][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

// Status of an execution, sent by the server. An unknown one is shown as it is.
export function statusText(status: string, t: Translate) {
  return status === 'running' || status === 'succeeded' || status === 'failed' ? t(status) : status;
}

// The server answers in English only. A message that is not listed here is shown as it is.
const serverMessagesInFrench: Record<string, string> = {
  'Wrong password.': 'Mot de passe incorrect.',
  'Type the email address of your account to confirm.': 'Ce n’est pas l’adresse email de ton compte.',
  'Invalid email or password.': 'Email ou mot de passe incorrect.',
  'Confirm your email address before logging in.': 'Confirme ton adresse email avant de te connecter.',
  'This account is disabled.': 'Ce compte est désactivé.',
  'This provider is not available.': 'Ce mode de connexion n’est pas disponible.',
  'The authorization attempt has expired, please try again.': 'La connexion a expiré, réessaie.',
  'This service is not available.': 'Ce service n’est pas disponible.',
  'This service is disabled.': 'Ce service est désactivé.',
  'The service could not be reached.': 'Le service ne répond pas.',
  'This redirect address is not allowed.': 'Le serveur n’accepte pas l’adresse de retour de l’application.',
  'Every requested permission is needed, please try again.':
    'Toutes les autorisations demandées sont nécessaires, réessaie.',
  'Unknown or already used authorization attempt.': 'Cette connexion a déjà servi, réessaie.',
  'The provider could not be reached.': 'Le service de connexion ne répond pas.',
  'Your account at this provider has no verified email address.':
    'Ton compte chez ce service n’a pas d’adresse email vérifiée.',
  'This username is already taken.': 'Ce pseudo est déjà pris.',
  'An account with this email already exists.': 'Un compte existe déjà avec cet email.',
  'Enter a valid email address.': 'Adresse email invalide.',
  'This field may not be blank.': 'Ce champ est obligatoire.',
  'This password is too common.': 'Ce mot de passe est trop courant.',
  'This password is entirely numeric.': 'Ce mot de passe ne contient que des chiffres.',
  'This password is too short. It must contain at least 8 characters.':
    'Ce mot de passe est trop court : 8 caractères au minimum.',
  'The email could not be sent, please try again later.':
    'L’email n’a pas pu être envoyé, réessaie plus tard.',
};

// Text to show for an error, in the language of the user
export function errorText(error: unknown, t: Translate, language: Language): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error ? error.message : t('unknownError');
  }
  if (error.status === 0) {
    return t('unreachable', { url: error.message });
  }
  if (!error.messages.length) {
    return t('serverError', { status: error.status });
  }
  return error.messages
    .map((message) => (language === 'fr' && serverMessagesInFrench[message]) || message)
    .join(' ');
}
