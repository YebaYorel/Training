// Revue trimestrielle en un clic (RNQ indicateur 32) : la preuve que l'analyse des risques (YEBA-DOC-25), les
// appréciations et les réclamations ALIMENTENT réellement des décisions, suivies et mesurées.
//
//   1. « Générer » : le moteur lit le registre des risques DOC-25 (importé une fois, puis recoté à chaque revue),
//      MESURE lui-même l'indicateur de surveillance de chaque risque quand la donnée existe (émargements, taux de
//      réponse, abandons, réclamations, veille, prises en charge…), et pré-remplit les six rubriques du modèle
//      DOC-25 §5 : participants, appréciations, réclamations et aléas, risques à recoter, actions, efficacité.
//   2. Le dirigeant complète : décisions retenues, nouvelles cotations, commentaires. Rien n'est décidé à sa place :
//      les propositions sont marquées « proposition » tant qu'il ne les a pas cochées.
//   3. « Valider » : compte rendu figé (empreinte SHA-256 au journal chaîné), actions cochées créées dans le registre
//      d'amélioration (avec échéance), cotations mises à jour et datées. Un compte rendu validé ne se modifie plus.
import { createHash } from 'node:crypto'
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { analyser } from './questionnaires.mjs'
import { ajouter, suggestions } from './qualite.mjs'
import { bornes } from './qualiopi.mjs'
import { demis, signesDe } from './presence.mjs'
import { texte } from './securite.mjs'

const sha = (x) => createHash('sha256').update(x).digest('hex')
export const crit = (r) => r.p * r.i
const seuil = (c) => (c >= 9 ? 'action immédiate' : c >= 6 ? 'surveillance trimestrielle' : 'revue annuelle')

/* ---------- Registre des risques (DOC-25 §3) ---------- */
export function importerRisques(liste) {
  if (!Array.isArray(liste) || !liste.length || liste.length > 200) throw Object.assign(new Error('Liste de risques attendue (format doc25-risques.json).'), { code: 400 })
  const n = (v) => Math.min(4, Math.max(1, Math.round(Number(v) || 0)))
  let crees = 0
  for (const x of liste) {
    const risque = texte(x.risque, 300)
    if (!risque) continue
    const existant = lister('risque', (r) => r.risque === risque)[0]
    enregistrer('risque', { ...(existant || { id: nouvelId('rsq_') }), processus: texte(x.processus, 60), risque, p: n(x.p), i: n(x.i), mesure: texte(x.mesure, 600), indicateur: texte(x.indicateur, 200), historique: existant?.historique || [] })
    if (!existant) crees++
  }
  tracer('risques.import', { total: liste.length, crees }, 'dirigeant')
  return risques()
}
export const risques = () => lister('risque').map((r) => ({ ...r, c: crit(r), seuil: seuil(crit(r)) })).sort((a, b) => b.c - a.c)

/* ---------- Trimestres ---------- */
export function bornesTrimestre(t) {
  const m = /^(\d{4})-T([1-4])$/.exec(t || '')
  if (!m) throw Object.assign(new Error('Trimestre attendu au format 2026-T4.'), { code: 400 })
  const a = Number(m[1])
  const q = Number(m[2])
  const debut = `${a}-${String((q - 1) * 3 + 1).padStart(2, '0')}-01`
  const fin = new Date(Date.UTC(a, q * 3, 0)).toISOString().slice(0, 10)
  return { debut, fin }
}
export const trimestreDe = (iso) => `${iso.slice(0, 4)}-T${Math.ceil(Number(iso.slice(5, 7)) / 3)}`
const dans = (d, { debut, fin }) => !!d && d.slice(0, 10) >= debut && d.slice(0, 10) <= fin
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null)

/* ---------- Mesures automatiques des indicateurs de surveillance ---------- */
function mesures(per) {
  const formations = lister('formation', (f) => f.statut !== 'annulee' && dans(bornes(f).debut, per))
  const stagiaires = formations.reduce((s, f) => s + (f.apprenants || []).length, 0)
  // Émargements : demi-journées réalisées sans photo ni émargement électronique complet
  let demiJ = 0
  let sansPreuve = 0
  for (const f of formations) {
    for (const j of (f.jours || []).filter((x) => !x.absente && dans(x.date, per))) {
      const ds = demis(f, j.date)
      const photo = lister('fichier', (x) => x.formation === f.id && x.categorie === 'emargement' && x.date === j.date).length > 0
      for (const d of ds.length ? ds : [{ demi: 'journee' }]) {
        demiJ++
        if (!photo && signesDe(f.id, j.date, d.demi).length < (f.apprenants || []).length) sansPreuve++
      }
    }
  }
  // Questionnaires à chaud : taux de réponse et satisfaction
  const chauds = lister('questionnaire', (q) => q.type === 'chaud' && formations.some((f) => f.id === q.formation))
  const repChaud = chauds.reduce((s, q) => s + lister('reponse', (r) => r.questionnaire === q.id).length, 0)
  const attChaud = chauds.reduce((s, q) => s + (lire('formation', q.formation)?.apprenants || []).length, 0)
  const analyses = lister('questionnaire', (q) => ['chaud', 'froid', 'entreprise', 'financeur'].includes(q.type) && formations.some((f) => f.id === q.formation)).map((q) => {
    try {
      return { q, a: analyser(q.id) }
    } catch {
      return null
    }
  }).filter(Boolean)
  const sat = analyses.filter((x) => x.q.type === 'chaud' && x.a.satisfaction !== null).map((x) => x.a.satisfaction)
  // Registres
  const reg = (n) => lister('registre', (r) => r.nature === n && dans(r.date, per))
  const rec = reg('reclamation')
  const delais = rec.filter((r) => r.dateReponse).map((r) => (Date.parse(r.dateReponse) - Date.parse(r.date)) / 86400000)
  const abandons = reg('abandon').filter((x) => x.type === 'abandon').length
  const veille = reg('veille')
  const pec = lister('priseEnCharge')
  const sansAccord = formations.filter((f) => f.financement === 'opco' && !pec.some((p) => p.formation === f.id && ['accordee', 'partielle', 'payee'].includes(p.statut))).length
  return {
    formations: formations.length,
    stagiaires,
    demiJournees: demiJ,
    demiSansEmargement: sansPreuve,
    tauxReponseChaud: pct(repChaud, attChaud),
    satisfaction: sat.length ? Math.round(sat.reduce((a, b) => a + b, 0) / sat.length) : null,
    pointsFaibles: analyses.flatMap((x) => (x.a.aTravailler || []).map((t) => `${x.q.titre} : « ${t.libelle} » ${t.taux} %`)).slice(0, 12),
    reclamations: rec.length,
    reclamationsTraitees: rec.filter((r) => ['traitee', 'close'].includes(r.statut)).length,
    delaiMoyenReponse: delais.length ? Math.round(delais.reduce((a, b) => a + b, 0) / delais.length) : null,
    tauxAbandon: pct(abandons, stagiaires),
    abandons,
    veille: veille.length,
    veilleParCategorie: Object.fromEntries(['legale', 'metiers', 'pedagogique', 'technologique', 'handicap'].map((c) => [c, veille.filter((v) => v.categorie === c).length])),
    handicap: reg('handicap').length,
    sessionsOpcoSansAccord: sansAccord,
    reclamationsListe: rec.map((r) => ({ date: r.date, objet: r.objet, statut: r.statut })),
    abandonsListe: reg('abandon').map((a) => ({ date: a.date, type: a.type, motif: a.motif, issue: a.issue })),
  }
}

/** Associe à chaque risque la mesure correspondante (si la donnée existe), et un signal de recotation. */
function mesurerRisque(r, m) {
  const t = `${r.indicateur} ${r.risque}`.toLowerCase()
  const s = (valeur, alerte, unite = '') => ({ valeur: valeur === null || valeur === undefined ? null : `${valeur}${unite}`, alerte: valeur === null || valeur === undefined ? null : alerte })
  if (/émargement|demi-journ/.test(t)) return s(m.demiSansEmargement, m.demiSansEmargement > 0, ` demi-journée(s) sans émargement sur ${m.demiJournees}`)
  if (/taux de réponse|questionnaires non envoy/.test(t)) return s(m.tauxReponseChaud, m.tauxReponseChaud !== null && m.tauxReponseChaud < 80, ' % de réponse à chaud')
  if (/abandon|décrochage/.test(t)) return s(m.tauxAbandon, m.tauxAbandon !== null && m.tauxAbandon > 10, ' % d’abandon')
  if (/délai moyen|réclamation/.test(t)) return s(m.delaiMoyenReponse, m.delaiMoyenReponse !== null && m.delaiMoyenReponse > 15, ' jour(s) de délai moyen de réponse')
  if (/veille|réglementaire/.test(t)) return s(m.veille, m.veille === 0, ' fiche(s) de veille ce trimestre')
  if (/accord écrit|opco non accord/.test(t)) return s(m.sessionsOpcoSansAccord, m.sessionsOpcoSansAccord > 0, ' session(s) OPCO sans accord enregistré')
  if (/écarts relevés en évaluation|non aligné/.test(t)) return s(m.pointsFaibles.length, m.pointsFaibles.length > 0, ' point(s) sous 80 % de satisfaction')
  return { valeur: null, alerte: null }
}

/* ---------- Génération ---------- */
export function generer(trimestre, { participants = 'Aurélien LUMEKA, dirigeant et responsable qualité' } = {}) {
  const per = bornesTrimestre(trimestre)
  const existante = lister('revue', (r) => r.trimestre === trimestre)[0]
  if (existante?.statut === 'validee') throw Object.assign(new Error('La revue de ce trimestre est déjà validée : elle ne se modifie plus.'), { code: 409 })
  const m = mesures(per)
  const rs = risques().map((r) => ({ id: r.id, processus: r.processus, risque: r.risque, p: r.p, i: r.i, c: r.c, seuil: r.seuil, mesure: r.mesure, indicateur: r.indicateur, mesureAuto: mesurerRisque(r, m) }))
  const ameliorations = lister('registre', (r) => r.nature === 'amelioration')
  const efficacite = ameliorations.filter((a) => dans(a.date, { debut: '2000-01-01', fin: per.fin }) && a.statut !== 'abandonnee').map((a) => ({ id: a.id, constat: a.constat, action: a.action, statut: a.statut, echeance: a.echeance, efficacite: a.efficacite || '', aMesurer: a.statut === 'realisee' && !a.efficacite }))
  const propositions = [
    ...rs.filter((r) => r.c >= 9 && !ameliorations.some((a) => a.sourceRef === r.id && a.statut !== 'realisee')).map((r) => ({ source: 'risque', sourceRef: r.id, constat: `Risque critique (C = ${r.c}) : ${r.risque}`, action: r.mesure })),
    ...rs.filter((r) => r.mesureAuto.alerte).map((r) => ({ source: 'risque', sourceRef: r.id, constat: `Indicateur dégradé — ${r.indicateur} : ${r.mesureAuto.valeur}`, action: `Renforcer : ${r.mesure}` })),
    ...suggestions().map((s) => ({ source: s.source, sourceRef: s.sourceRef, constat: s.constat, action: s.action || 'À définir' })),
  ].slice(0, 40).map((p, k) => ({ ...p, n: k + 1, retenue: false, echeance: null }))
  const r = enregistrer('revue', {
    ...(existante || { id: nouvelId('rev_') }),
    trimestre,
    periode: per,
    statut: 'brouillon',
    participants: existante?.participants || participants,
    mesures: m,
    risques: rs,
    efficacite,
    propositions,
    recotations: existante?.recotations || {},
    commentaires: existante?.commentaires || '',
    generee: new Date().toISOString(),
  })
  tracer('revue.generee', { revue: r.id, trimestre, risques: rs.length, propositions: propositions.length }, 'dirigeant')
  return r
}

export function completer(id, b) {
  const r = lire('revue', id)
  if (!r) throw Object.assign(new Error('Revue introuvable.'), { code: 404 })
  if (r.statut === 'validee') throw Object.assign(new Error('Revue validée : elle ne se modifie plus.'), { code: 409 })
  return modifier('revue', id, (x) => {
    if (b.participants !== undefined) x.participants = texte(b.participants, 400)
    if (b.commentaires !== undefined) x.commentaires = texte(b.commentaires, 4000)
    if (Array.isArray(b.propositions)) for (const p of b.propositions) {
      const cible = x.propositions.find((y) => y.n === p.n)
      if (!cible) continue
      if (p.retenue !== undefined) cible.retenue = p.retenue === true
      if (p.action !== undefined) cible.action = texte(p.action, 1500)
      if (p.echeance !== undefined) cible.echeance = /^\d{4}-\d{2}-\d{2}$/.test(p.echeance || '') ? p.echeance : null
    }
    if (Array.isArray(b.decisions)) for (const d of b.decisions.slice(0, 20)) {
      const constat = texte(d.constat, 1500)
      const action = texte(d.action, 1500)
      if (constat && action) x.propositions.push({ n: x.propositions.length + 1, source: 'audit', sourceRef: `revue:${x.trimestre}`, constat, action, retenue: true, echeance: /^\d{4}-\d{2}-\d{2}$/.test(d.echeance || '') ? d.echeance : null })
    }
    if (b.recotations && typeof b.recotations === 'object') for (const [rid, v] of Object.entries(b.recotations)) {
      if (!x.risques.some((y) => y.id === rid)) continue
      const n = (k) => Math.min(4, Math.max(1, Math.round(Number(k) || 0)))
      x.recotations[rid] = { p: n(v.p), i: n(v.i), motif: texte(v.motif, 300) }
    }
  })
}

export function valider(id, html) {
  const r = lire('revue', id)
  if (!r) throw Object.assign(new Error('Revue introuvable.'), { code: 404 })
  if (r.statut === 'validee') throw Object.assign(new Error('Revue déjà validée.'), { code: 409 })
  const retenues = r.propositions.filter((p) => p.retenue)
  if (!retenues.length && !r.commentaires) throw Object.assign(new Error('Retenez au moins une action ou expliquez en commentaire pourquoi aucune action n’est nécessaire : un auditeur l’attend.'), { code: 400 })
  const actions = retenues.map((p) => ajouter('amelioration', { source: ['reclamation', 'evaluation', 'audit', 'veille', 'formateur'].includes(p.source) ? p.source : 'audit', sourceRef: p.sourceRef, constat: p.constat, action: p.action, echeance: p.echeance, statut: 'prevue' }).id)
  const date = new Date().toISOString().slice(0, 10)
  for (const [rid, v] of Object.entries(r.recotations)) modifier('risque', rid, (x) => {
    x.historique = [...(x.historique || []), { date, p: x.p, i: x.i, motif: v.motif || `Revue ${r.trimestre}` }]
    Object.assign(x, { p: v.p, i: v.i, revueLe: date })
  })
  for (const x of r.risques) if (!r.recotations[x.id]) modifier('risque', x.id, (y) => (y.revueLe = date))
  const empreinte = sha(html)
  const v = modifier('revue', id, (x) => Object.assign(x, { statut: 'validee', valideeLe: new Date().toISOString(), actionsCreees: actions, html, empreinte }))
  tracer('revue.validee', { revue: id, trimestre: r.trimestre, actions: actions.length, recotations: Object.keys(r.recotations).length, empreinte }, 'dirigeant')
  return v
}

/* ---------- Compte rendu (HTML imprimable, accessible) ---------- */
export function compteRendu(r, esc, organisme = {}) {
  if (r.statut === 'validee' && r.html) return r.html
  const m = r.mesures
  const d = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
  const val = (v, u = '') => (v === null || v === undefined ? '<em>pas de donnée</em>' : `${esc(v)}${u}`)
  const lignesRisques = r.risques.map((x) => {
    const rc = r.recotations[x.id]
    const nc = rc ? rc.p * rc.i : null
    return `<tr><td>${esc(x.processus)}</td><td>${esc(x.risque)}</td><td>${x.p}×${x.i} = <b>${x.c}</b>${rc ? `<br>→ ${rc.p}×${rc.i} = <b>${nc}</b>${rc.motif ? `<br><small>${esc(rc.motif)}</small>` : ''}` : ''}</td><td>${esc(x.indicateur)}</td><td>${x.mesureAuto.valeur ? `${esc(x.mesureAuto.valeur)}${x.mesureAuto.alerte ? ' <b>⚠ dégradé</b>' : ' ✓'}` : '<em>à renseigner</em>'}</td></tr>`
  }).join('')
  const props = r.propositions.map((p) => `<tr><td>${p.n}</td><td>${esc(p.constat)}</td><td>${esc(p.action)}</td><td>${p.retenue ? `<b>Retenue</b>${p.echeance ? `<br>échéance ${esc(p.echeance)}` : ''}` : 'Proposition non retenue'}</td></tr>`).join('')
  const eff = r.efficacite.map((a) => `<tr><td>${esc(a.constat)}</td><td>${esc(a.action)}</td><td>${esc(a.statut)}</td><td>${a.efficacite ? esc(a.efficacite) : a.aMesurer ? '<b>Efficacité à mesurer</b>' : '—'}</td></tr>`).join('')
  return `<h1>Revue trimestrielle ${esc(r.trimestre)}</h1>
<p>${esc(organisme.nom || '')} — période du ${d(r.periode.debut)} au ${d(r.periode.fin)}. Référence : YEBA-DOC-25 §5 (modèle de revue) — RNQ indicateur 32.
${r.statut === 'validee' ? `<br><b>Validée le ${esc(new Date(r.valideeLe).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))}</b>.` : '<br><b>Brouillon pré-rempli</b> : à compléter et valider par le dirigeant.'}</p>
<h2>1. Participants</h2><p>${esc(r.participants)}</p>
<h2>2. Appréciations</h2><ul>
<li>Formations du trimestre : ${m.formations} — stagiaires : ${m.stagiaires}</li>
<li>Taux de réponse à l’évaluation à chaud : ${val(m.tauxReponseChaud, ' %')} (objectif ≥ 80 %)</li>
<li>Satisfaction (note ≥ 4/5) : ${val(m.satisfaction, ' %')}</li>
<li>Points faibles (sous 80 %) : ${m.pointsFaibles.length ? `<ul>${m.pointsFaibles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : 'aucun relevé'}</li></ul>
<h2>3. Réclamations et aléas</h2><ul>
<li>Réclamations reçues : ${m.reclamations} — traitées : ${m.reclamationsTraitees} — délai moyen de réponse : ${val(m.delaiMoyenReponse, ' jour(s)')}</li>
${m.reclamationsListe.map((x) => `<li>${esc(x.date)} — ${esc(x.objet)} (${esc(x.statut)})</li>`).join('')}
<li>Abandons : ${m.abandons} (taux ${val(m.tauxAbandon, ' %')}) — demandes d’aménagement : ${m.handicap}</li>
<li>Demi-journées sans émargement : ${m.demiSansEmargement} sur ${m.demiJournees}</li>
<li>Fiches de veille : ${m.veille} (légale ${m.veilleParCategorie.legale}, métiers ${m.veilleParCategorie.metiers}, pédagogique ${m.veilleParCategorie.pedagogique}, technologique ${m.veilleParCategorie.technologique}, handicap ${m.veilleParCategorie.handicap})</li></ul>
<h2>4. Risques (DOC-25) : cotations et indicateurs mesurés</h2>
${r.risques.length ? `<table><thead><tr><th scope="col">Processus</th><th scope="col">Risque</th><th scope="col">P × I = C</th><th scope="col">Indicateur de surveillance</th><th scope="col">Mesure du trimestre</th></tr></thead><tbody>${lignesRisques}</tbody></table>` : '<p><b>Registre des risques non importé</b> : importez doc25-risques.json (Qualité → Risques).</p>'}
<h2>5. Actions décidées</h2>
${props ? `<table><thead><tr><th scope="col">N°</th><th scope="col">Constat</th><th scope="col">Action</th><th scope="col">Décision</th></tr></thead><tbody>${props}</tbody></table>` : '<p>Aucune proposition.</p>'}
<h2>6. Efficacité des actions précédentes</h2>
${eff ? `<table><thead><tr><th scope="col">Constat</th><th scope="col">Action</th><th scope="col">Statut</th><th scope="col">Efficacité mesurée</th></tr></thead><tbody>${eff}</tbody></table>` : '<p>Aucune action antérieure.</p>'}
<h2>Commentaires du dirigeant</h2><p>${r.commentaires ? esc(r.commentaires) : '<em>à compléter</em>'}</p>
<p>Responsable de toutes les mesures : ${esc(organisme.representant || 'le dirigeant')}. Les actions retenues sont inscrites au registre d’amélioration (YEBA Center) à la validation.</p>`
}
