// Lecture à voix haute, pour les personnes malvoyantes ou qui lisent difficilement.
// Synthèse vocale du navigateur (Web Speech API) : aucune bibliothèque, aucun serveur du Pilotage.
// RGPD : certaines voix « en ligne » (ex. « Google français » dans Chrome) envoient le texte aux serveurs de l'éditeur
// du navigateur. On choisit donc d'abord une voix française INSTALLÉE sur l'appareil (localService) ; s'il n'y en a pas,
// on le dit au lieu d'envoyer le texte en silence.

const synthese = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

export const lecturePossible = () => !!synthese()

function voixFrancaises() {
  const s = synthese()
  if (!s) return []
  return s.getVoices().filter((v) => /^fr(-|_|$)/i.test(v.lang))
}

/** Voix locale française de préférence ; null si seule une voix en ligne existe et n'est pas autorisée. */
export function choisirVoix({ enLigne = false } = {}) {
  const v = voixFrancaises()
  const locales = v.filter((x) => x.localService)
  return locales.find((x) => /fr-FR/i.test(x.lang)) || locales[0] || (enLigne ? v[0] || null : null)
}

/** Attendre le chargement des voix (asynchrone dans Chrome). */
export function voixPretes() {
  const s = synthese()
  if (!s) return Promise.resolve([])
  if (s.getVoices().length) return Promise.resolve(s.getVoices())
  return new Promise((ok) => {
    const fin = () => ok(s.getVoices())
    s.addEventListener('voiceschanged', fin, { once: true })
    setTimeout(fin, 1500)
  })
}

/** Découpe en phrases de moins de 220 caractères (Chrome coupe les énoncés trop longs). */
export function morceaux(texte) {
  const propre = String(texte || '').replace(/\s+/g, ' ').trim()
  const phrases = propre.match(/[^.!?;:]+[.!?;:]*\s*/g) || []
  const out = []
  for (const p of phrases) {
    if (p.length <= 220) out.push(p.trim())
    else for (let i = 0; i < p.length; i += 200) out.push(p.slice(i, i + 200).trim())
  }
  return out.filter(Boolean)
}

/**
 * Lit un texte. Renvoie une fonction d'arrêt.
 * options : vitesse (0,7 à 1,3), enLigne (autoriser une voix en ligne), surFin, surErreur.
 */
export function lireTexte(texte, { vitesse = 1, enLigne = false, surFin = () => {}, surErreur = () => {} } = {}) {
  const s = synthese()
  if (!s) {
    surErreur('Ce navigateur ne sait pas lire à voix haute.')
    return () => {}
  }
  s.cancel()
  const voix = choisirVoix({ enLigne })
  if (!voix) {
    surErreur('Aucune voix française installée sur cet appareil. Installez-en une (Réglages > Accessibilité > Contenu énoncé, ou Paramètres > Heure et langue > Voix), ou utilisez le lecteur d’écran de l’appareil.')
    return () => {}
  }
  let arrete = false
  const liste = morceaux(texte)
  liste.forEach((m, i) => {
    const u = new SpeechSynthesisUtterance(m)
    u.voice = voix
    u.lang = voix.lang
    u.rate = Math.min(1.3, Math.max(0.7, vitesse))
    if (i === liste.length - 1) u.onend = () => !arrete && surFin()
    u.onerror = (e) => e.error !== 'canceled' && e.error !== 'interrupted' && surErreur('La lecture s’est interrompue.')
    s.speak(u)
  })
  return () => {
    arrete = true
    s.cancel()
  }
}

/** Texte lisible d'un élément de la page (titres, paragraphes, listes, champs), sans les icônes ni les boutons. */
export function texteDeLaPage(racine) {
  if (!racine) return ''
  const clone = racine.cloneNode(true)
  clone.querySelectorAll('svg, button, script, style, [aria-hidden="true"], .ne-pas-lire').forEach((n) => n.remove())
  return clone.innerText || clone.textContent || ''
}
