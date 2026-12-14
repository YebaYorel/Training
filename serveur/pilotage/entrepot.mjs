// Entrepôt du moteur Pilotage : une base SQLite locale au serveur (hébergé dans l'UE), sans dépendance.
// Pourquoi pas Airtable en direct : le plan gratuit d'Airtable est limité à 1 000 appels d'API par mois
// (support.airtable.com, « Managing API call limits »). Le moteur garde donc ses propres données et ne
// synchronise Airtable / Baserow que par lots (voir connecteurs.mjs).
//
// Modèle : un « magasin de documents » (type, id, data JSON) + deux tables techniques :
//   • compteurs : numérotation sans trou (factures, devis — CGI ann. II art. 242 nonies A) ;
//   • journal   : journal des preuves CHAÎNÉ (chaque ligne contient l'empreinte SHA-256 de la précédente) :
//                 toute modification a posteriori se détecte (verifierJournal). Preuve utile en audit Qualiopi.
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

let db = null

export function ouvrir(chemin = process.env.PILOTAGE_BASE || 'donnees-pilotage/pilotage.sqlite') {
  if (db) return db
  if (chemin !== ':memory:') mkdirSync(dirname(chemin), { recursive: true, mode: 0o700 })
  db = new DatabaseSync(chemin)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS objets (
      type TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
      cree TEXT NOT NULL, maj TEXT NOT NULL, PRIMARY KEY (type, id)
    );
    CREATE INDEX IF NOT EXISTS objets_maj ON objets(type, maj);
    CREATE TABLE IF NOT EXISTS compteurs (nom TEXT PRIMARY KEY, valeur INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS journal (
      n INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, acteur TEXT NOT NULL,
      action TEXT NOT NULL, detail TEXT NOT NULL, precedent TEXT NOT NULL, empreinte TEXT NOT NULL
    );
  `)
  return db
}

/**
 * Sauvegarde à chaud, cohérente (VACUUM INTO : copie compacte, sans bloquer le serveur), puis rotation.
 * Les pièces (photos d'émargement, documents) sont dans PILOTAGE_FICHIERS : à copier aussi (voir README).
 */
export function sauvegarder(dossier = process.env.PILOTAGE_SAUVEGARDES || 'donnees-pilotage/sauvegardes', garder = 14) {
  if (!db) throw new Error('Base non ouverte.')
  mkdirSync(dossier, { recursive: true, mode: 0o700 })
  const nom = `pilotage-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`
  const chemin = join(dossier, nom)
  if (/['\0]/.test(chemin)) throw new Error('Chemin de sauvegarde invalide.')
  db.exec(`VACUUM INTO '${chemin}'`)
  chmodSync(chemin, 0o600)
  const anciennes = readdirSync(dossier).filter((f) => /^pilotage-.*\.sqlite$/.test(f)).sort()
  for (const f of anciennes.slice(0, Math.max(0, anciennes.length - garder))) rmSync(join(dossier, f))
  tracer('sauvegarde', { fichier: nom })
  regler('derniereSauvegarde', new Date().toISOString())
  return chemin
}

export function fermer() {
  db?.close()
  db = null
}

const maintenant = () => new Date().toISOString()
export const nouvelId = (prefixe = '') => prefixe + randomBytes(9).toString('base64url')

/* ---------- Documents ---------- */
export function lire(type, id) {
  const l = ouvrir().prepare('SELECT data FROM objets WHERE type = ? AND id = ?').get(type, id)
  return l ? JSON.parse(l.data) : null
}

/**
 * Liste les objets d'un type. Les objets de l'espace Test (`test: true`) sont exclus par défaut : ils ne
 * comptent jamais dans les statistiques, le BPF, Qualiopi ou les avis. `{ test: true }` les inclut, à réserver
 * aux lectures ciblées sur un identifiant (une formation, un questionnaire).
 */
export function lister(type, filtre = () => true, { test = false } = {}) {
  return ouvrir()
    .prepare('SELECT data FROM objets WHERE type = ? ORDER BY cree')
    .all(type)
    .map((l) => JSON.parse(l.data))
    .filter((o) => (test || o.test !== true) && filtre(o))
}

export function enregistrer(type, objet) {
  const o = { ...objet, id: objet.id || nouvelId(type.slice(0, 3) + '_') }
  const t = maintenant()
  o.maj = t
  o.cree ||= t
  ouvrir()
    .prepare('INSERT INTO objets (type, id, data, cree, maj) VALUES (?, ?, ?, ?, ?) ON CONFLICT(type, id) DO UPDATE SET data = excluded.data, maj = excluded.maj')
    .run(type, o.id, JSON.stringify(o), o.cree, t)
  return o
}

/** Modifie un document par une fonction ; renvoie le document modifié (ou null s'il n'existe pas). */
export function modifier(type, id, fn) {
  const o = lire(type, id)
  if (!o) return null
  fn(o)
  return enregistrer(type, o)
}

export function supprimer(type, id) {
  return ouvrir().prepare('DELETE FROM objets WHERE type = ? AND id = ?').run(type, id).changes > 0
}

/* ---------- Numérotation continue, sans trou ---------- */
export function prochainNumero(nom) {
  const base = ouvrir()
  base.exec('BEGIN IMMEDIATE')
  try {
    const l = base.prepare('SELECT valeur FROM compteurs WHERE nom = ?').get(nom)
    const v = (l?.valeur || 0) + 1
    base.prepare('INSERT INTO compteurs (nom, valeur) VALUES (?, ?) ON CONFLICT(nom) DO UPDATE SET valeur = excluded.valeur').run(nom, v)
    base.exec('COMMIT')
    return v
  } catch (e) {
    base.exec('ROLLBACK')
    throw e
  }
}

/* ---------- Journal des preuves chaîné ---------- */
const empreinte = (l) => createHash('sha256').update([l.date, l.acteur, l.action, l.detail, l.precedent].join('␟')).digest('hex')

export function tracer(action, detail = {}, acteur = 'moteur') {
  const base = ouvrir()
  const dernier = base.prepare('SELECT empreinte FROM journal ORDER BY n DESC LIMIT 1').get()
  const l = { date: maintenant(), acteur, action, detail: JSON.stringify(detail), precedent: dernier?.empreinte || '0'.repeat(64) }
  l.empreinte = empreinte(l)
  base.prepare('INSERT INTO journal (date, acteur, action, detail, precedent, empreinte) VALUES (?, ?, ?, ?, ?, ?)').run(l.date, l.acteur, l.action, l.detail, l.precedent, l.empreinte)
  for (const fn of ecouteurs) {
    try {
      fn({ ...l, detail })
    } catch (e) {
      console.error('[pilotage] écouteur du journal :', e.message)
    }
  }
  return l
}
// Écouteurs du journal (notifications en temps réel) : une erreur d'écouteur n'empêche jamais la trace.
const ecouteurs = new Set()
export const surTrace = (fn) => (ecouteurs.add(fn), () => ecouteurs.delete(fn))

export function lireJournal(limite = 200) {
  return ouvrir()
    .prepare('SELECT n, date, acteur, action, detail, empreinte FROM journal ORDER BY n DESC LIMIT ?')
    .all(limite)
    .map((l) => ({ ...l, detail: JSON.parse(l.detail) }))
}

/** Recalcule toute la chaîne : renvoie { ok, rompuA } — rompuA = n° de la première ligne altérée. */
export function verifierJournal() {
  let precedent = '0'.repeat(64)
  for (const l of ouvrir().prepare('SELECT * FROM journal ORDER BY n').all()) {
    if (l.precedent !== precedent || empreinte(l) !== l.empreinte) return { ok: false, rompuA: l.n }
    precedent = l.empreinte
  }
  return { ok: true }
}

/* ---------- Réglages ---------- */
export const reglage = (cle, defaut = null) => lire('reglage', cle)?.valeur ?? defaut
export const regler = (cle, valeur) => enregistrer('reglage', { id: cle, valeur })
