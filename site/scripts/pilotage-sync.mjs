#!/usr/bin/env node
// Récupère les résultats publiés par le Pilotage (indicateurs choisis dans Réglages + avis consentis)
// et écrit site/src/resultats.json, seul fichier lu par le site.
//
//   PILOTAGE_URL=https://pilotage.exemple.re node site/scripts/pilotage-sync.mjs
//
// Pourquoi au moment du build et pas dans le navigateur du visiteur :
//   • le site reste statique, pré-rendu, lisible sans JavaScript (SEO, GEO) ;
//   • l'adresse du Pilotage n'est jamais exposée aux visiteurs (moins de surface d'attaque) ;
//   • aucune requête du visiteur vers un autre domaine (RGPD : pas de traceur, pas d'IP transmise).
// Le Pilotage ne publie déjà que des agrégats et des avis consentis signés « Prénom I. » ;
// ce script revalide tout de même chaque champ (défense en profondeur).

import { readFile, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SORTIE = resolve(dirname(fileURLToPath(import.meta.url)), '../src/resultats.json')
const URL_PILOTAGE = (process.env.PILOTAGE_URL || '').replace(/\/+$/, '')
const CLES = ['satisfaction', 'recommandation', 'objectifsAtteints', 'reussite', 'miseEnPratique', 'stagiaires']

const texte = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const entier = (v, min, max) => (Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null)

export function nettoyer(brut) {
  const indicateurs = {}
  for (const k of CLES) {
    const i = brut?.indicateurs?.[k]
    if (!i) continue
    const valeur = entier(i.valeur, 0, k === 'stagiaires' ? 1e6 : 100)
    if (valeur == null) continue
    indicateurs[k] = { valeur, ...(entier(i.repondants, 1, 1e6) ? { repondants: entier(i.repondants, 1, 1e6) } : {}) }
  }
  const temoignages = (Array.isArray(brut?.temoignages) ? brut.temoignages : [])
    .map((t) => ({ id: texte(t.id, 16).replace(/[^a-f0-9]/g, ''), texte: texte(t.texte, 400), auteur: texte(t.auteur, 40), formation: texte(t.formation, 120) }))
    // « Prénom I. » uniquement : jamais de nom complet sur le site (RGPD, minimisation)
    .filter((t) => t.id && t.texte.length >= 12 && (/^[\p{L}' -]{1,30} \p{Lu}\.$/u.test(t.auteur) || /^[\p{L}'-]{1,30}$/u.test(t.auteur)))
    .slice(-40)
  return { maj: texte(brut?.maj, 30) || null, indicateurs, temoignages }
}

async function principal() {
  if (!URL_PILOTAGE) {
    console.log('PILOTAGE_URL absent : résultats du site inchangés.')
    return
  }
  if (!/^https:\/\//.test(URL_PILOTAGE) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL_PILOTAGE)) throw new Error('PILOTAGE_URL doit être en https.')
  const r = await fetch(URL_PILOTAGE + '/p/api/site', { signal: AbortSignal.timeout(15000), redirect: 'error' })
  if (!r.ok) throw new Error(`Pilotage : HTTP ${r.status}`)
  const propre = nettoyer(await r.json())
  const avant = await readFile(SORTIE, 'utf8').catch(() => '')
  const apres = JSON.stringify(propre, null, 2) + '\n'
  if (avant !== apres) await writeFile(SORTIE, apres)
  console.log(`Résultats du site : ${Object.keys(propre.indicateurs).length} indicateur(s), ${propre.temoignages.length} avis.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal().catch((e) => { console.error(e.message); process.exit(1) })
