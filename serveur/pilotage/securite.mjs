// Sécurité du moteur Pilotage (sans dépendance).
//   • Dirigeant : phrase de passe (scrypt) + code à 6 chiffres d'une appli d'authentification (TOTP, RFC 6238).
//   • Session : cookie HttpOnly, SameSite=Strict, Secure, identifiant aléatoire de 256 bits ; seule son empreinte
//     est gardée en mémoire. Expiration : 30 min d'inactivité, 10 h au maximum.
//   • Anti-CSRF : SameSite=Strict + en-tête obligatoire « X-Pilotage: 1 » + contrôle de l'origine.
//   • Apprenants : aucun compte. Liens et QR codes signés (HMAC-SHA256), limités dans le temps et à UN questionnaire.
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb)
const E = process.env
const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }

/* ---------- Phrase de passe ---------- */
export async function hacherMotDePasse(mdp) {
  const sel = randomBytes(16)
  const h = await scrypt(mdp.normalize('NFKC'), sel, 32, PARAMS)
  return `scrypt$${sel.toString('base64url')}$${h.toString('base64url')}`
}

export async function verifierMotDePasse(mdp, stocke) {
  const [algo, sel64, h64] = String(stocke || '').split('$')
  if (algo !== 'scrypt' || !sel64 || !h64) return false
  const h = await scrypt(String(mdp).normalize('NFKC'), Buffer.from(sel64, 'base64url'), 32, PARAMS)
  return egal(h, Buffer.from(h64, 'base64url'))
}

function egal(a, b) {
  const x = Buffer.isBuffer(a) ? a : Buffer.from(String(a))
  const y = Buffer.isBuffer(b) ? b : Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

/* ---------- TOTP (Google Authenticator, Aegis, FreeOTP…) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function nouveauSecretTotp() {
  const o = randomBytes(20)
  let bits = ''
  for (const x of o) bits += x.toString(2).padStart(8, '0')
  return bits.match(/.{5}/g).map((b) => B32[parseInt(b, 2)]).join('')
}
function base32(s) {
  const bits = s.replace(/=+$/, '').toUpperCase().split('').map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
}
export function codeTotp(secret, t = Date.now(), pas = 30) {
  const c = Buffer.alloc(8)
  c.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / pas)))
  const h = createHmac('sha1', base32(secret)).update(c).digest()
  const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
const totpUtilises = new Map()
export function verifierTotp(secret, code) {
  if (!/^\d{6}$/.test(String(code))) return false
  for (const d of [-1, 0, 1]) {
    const attendu = codeTotp(secret, Date.now() + d * 30000)
    if (egal(attendu, String(code))) {
      // Un code ne sert qu'une fois (rejeu impossible)
      const k = attendu + ':' + Math.floor(Date.now() / 30000 + d)
      if (totpUtilises.has(k)) return false
      totpUtilises.set(k, Date.now() + 120000)
      return true
    }
  }
  return false
}

/* ---------- Sessions ---------- */
const sessions = new Map() // empreinte → { debut, vu }
const INACTIVITE = 30 * 60000
const DUREE_MAX = 10 * 3600000
const empreinte = (s) => createHash('sha256').update(s).digest('hex')
export const NOM_COOKIE = E.PILOTAGE_DEV === '1' ? 'pilotage' : '__Host-pilotage'

export function ouvrirSession() {
  const jeton = randomBytes(32).toString('base64url')
  sessions.set(empreinte(jeton), { debut: Date.now(), vu: Date.now() })
  return jeton
}
export function cookieSession(jeton, effacer = false) {
  const secure = E.PILOTAGE_DEV === '1' ? '' : '; Secure'
  return `${NOM_COOKIE}=${effacer ? '' : jeton}; Path=/; HttpOnly; SameSite=Strict${secure}; Max-Age=${effacer ? 0 : DUREE_MAX / 1000}`
}
function lireCookie(req) {
  for (const p of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = p.trim().split('=')
    if (k === NOM_COOKIE) return v.join('=')
  }
  return null
}
export function sessionValide(req) {
  const j = lireCookie(req)
  if (!j) return false
  const s = sessions.get(empreinte(j))
  const t = Date.now()
  if (!s || t - s.vu > INACTIVITE || t - s.debut > DUREE_MAX) {
    if (s) sessions.delete(empreinte(j))
    return false
  }
  s.vu = t
  return true
}
export function fermerSession(req) {
  const j = lireCookie(req)
  if (j) sessions.delete(empreinte(j))
}
export const fermerToutesSessions = () => sessions.clear()

/* ---------- Jetons signés pour les apprenants (QR codes, liens e-mail) ---------- */
function cleJetons() {
  const k = E.PILOTAGE_SECRET
  if (!k || k.length < 32) throw Object.assign(new Error('PILOTAGE_SECRET manquant ou trop court (32 caractères minimum).'), { code: 503 })
  return k
}
/** Jeton : <portée>.<id>.<expiration>.<signature>. La portée empêche d'utiliser un jeton de quiz comme lien d'évaluation. */
export function signer(portee, id, joursValidite = 60) {
  const exp = Math.floor(Date.now() / 1000) + joursValidite * 86400
  const corps = `${portee}.${id}.${exp}`
  return corps + '.' + createHmac('sha256', cleJetons()).update(corps).digest('base64url').slice(0, 32)
}
export function verifierJeton(jeton, portee) {
  const m = /^([a-z]{1,12})\.([A-Za-z0-9_-]{4,40})\.(\d{9,11})\.([A-Za-z0-9_-]{32})$/.exec(String(jeton || ''))
  if (!m || m[1] !== portee) return null
  const attendu = createHmac('sha256', cleJetons()).update(`${m[1]}.${m[2]}.${m[3]}`).digest('base64url').slice(0, 32)
  if (!egal(attendu, m[4])) return null
  if (Number(m[3]) * 1000 < Date.now()) return null
  return m[2]
}

/* ---------- Limiteur de débit ---------- */
const compteurs = new Map()
export function limite(cle, max, fenetreMs) {
  const t = Date.now()
  const c = compteurs.get(cle)
  if (!c || c.fin < t) {
    compteurs.set(cle, { n: 1, fin: t + fenetreMs })
    return true
  }
  return ++c.n <= max
}
setInterval(() => {
  const t = Date.now()
  for (const [k, v] of compteurs) if (v.fin < t) compteurs.delete(k)
  for (const [k, v] of totpUtilises) if (v < t) totpUtilises.delete(k)
  for (const [k, s] of sessions) if (t - s.vu > INACTIVITE || t - s.debut > DUREE_MAX) sessions.delete(k)
}, 60000).unref()

/* ---------- Nettoyage des entrées ---------- */
/** Texte libre : caractères de contrôle retirés, longueur bornée. */
export const texte = (v, max = 500) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max)
export const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i
export const DATE = /^\d{4}-\d{2}-\d{2}$/
export const ID = /^[A-Za-z0-9_-]{3,40}$/
export const nombre = (v, min = 0, max = 1e9) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
}
/** Échappe une valeur avant de l'insérer dans du HTML (e-mails, documents imprimables). */
export const html = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
