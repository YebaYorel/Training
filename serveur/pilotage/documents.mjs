// Documents imprimables (A4) : facture, devis, rapport d'évaluation, dossier pédagogique.
// Charte YEBA : bleu #1B3A6B, or #C9AB4C (jamais en texte sur fond blanc), Montserrat / Inter, corps ≥ 11 pt.
// Marque blanche (sous-traitance) : AUCUNE mention de YEBA sur les documents destinés aux stagiaires.
// PDF : si Playwright/Chromium est installé sur le serveur, le PDF est produit ici ; sinon le navigateur
// imprime la page (Ctrl+P → « Enregistrer au format PDF »), même rendu.
import { createRequire } from 'node:module'
import { html as h } from './securite.mjs'

const eur = (n) => (Number(n) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const dfr = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) : '')

export function page(titre, corps, { marque = true, pied = '', gros = false, entete = '' } = {}) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${h(titre)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
@page{size:A4;margin:16mm 15mm 18mm}
*{box-sizing:border-box}body{font-family:Inter,Arial,sans-serif;color:#121212;font-size:11.5pt;line-height:1.5;margin:0}
h1,h2,h3{font-family:Montserrat,Arial,sans-serif;color:#1B3A6B;margin:.2em 0 .4em}h1{font-size:20pt}h2{font-size:14pt;border-bottom:2px solid #C9AB4C;padding-bottom:3px;margin-top:1.2em}h3{font-size:12pt}
.bandeau{background:#1B3A6B;color:#fff;padding:14px 18px;border-radius:10px;display:flex;flex-wrap:wrap;gap:6px 18px;justify-content:space-between;align-items:center}
.bandeau strong{font-family:Montserrat,Arial,sans-serif;font-size:15pt;letter-spacing:.04em}.bandeau .or{color:#C9AB4C}
table{width:100%;border-collapse:collapse;margin:.6em 0}th,td{border:1px solid #cfd6e2;padding:7px 9px;text-align:left;vertical-align:top}
th{background:#1B3A6B;color:#fff;font-weight:600}td.n,th.n{text-align:right;white-space:nowrap}
.total td{font-weight:700;background:#f4f1e8}.mentions{font-size:9.5pt;color:#333;margin-top:1.4em}.deux{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.carte{border:1px solid #cfd6e2;border-radius:10px;padding:10px 14px}.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.kpi div{background:#1B3A6B;color:#fff;border-radius:10px;padding:10px;text-align:center}.kpi b{display:block;font-size:20pt;color:#C9AB4C;font-family:Montserrat,Arial}
.barre{background:#e2e7ef;border-radius:6px;height:14px;overflow:hidden}.barre i{display:block;height:100%;background:#1B3A6B}
.alerte{background:#fde7e6;border-left:5px solid #a3262a;padding:8px 12px;border-radius:6px}.ok{background:#e3f3ea;border-left:5px solid #1e7a4c;padding:8px 12px;border-radius:6px}
${gros ? 'body{font-size:15pt;line-height:1.6}h1{font-size:26pt}h2{font-size:19pt}h3{font-size:16pt}footer,.mentions{font-size:12pt}' : ''}
.neutre{background:#f1f3f6;color:#121212;padding:14px 18px;border-radius:10px;border-left:6px solid #121212}.neutre strong{font-size:15pt}
.manque{background:#fde7e6;color:#7a1212;border:2px dashed #a3262a;border-radius:4px;padding:0 4px;font-weight:700}
.signature{border:2px solid #1B3A6B;border-radius:10px;padding:10px 14px;margin-top:1em;page-break-inside:avoid}.cases span{display:inline-block;margin-right:18px}
blockquote{margin:.4em 0;padding:6px 12px;border-left:4px solid #C9AB4C;background:#f7f5ee}
footer{margin-top:2em;font-size:9pt;color:#4a5870;border-top:1px solid #cfd6e2;padding-top:6px}
</style></head><body>
${marque ? '<header class="bandeau"><strong>YEBA <span class="or">FORMATIONS</span></strong><span>Organisme de formation certifié Qualiopi</span></header>' : entete ? `<header class="neutre"><strong>${h(entete)}</strong></header>` : ''}
<main>
${corps}
</main>
<footer>${pied}</footer></body></html>`
}

/* ---------- Facture ---------- */
export function facture(fa) {
  const v = fa.vendeur || {}
  const lignes = fa.lignes.map((l) => `<tr><td>${h(l.designation)}</td><td class="n">${h(l.quantite)} ${h(l.unite)}</td><td class="n">${eur(l.prixUnitaire)}</td><td class="n">${eur(l.quantite * l.prixUnitaire)}</td></tr>`).join('')
  const corps = `
<div class="deux" style="margin-top:14px">
  <div><h1>Facture ${h(fa.numero || '(brouillon)')}</h1><p>Date : <b>${dfr(fa.date) || 'à l’émission'}</b><br>Échéance : <b>${dfr(fa.echeance) || '—'}</b>${fa.referenceClient ? `<br>Votre référence : ${h(fa.referenceClient)}` : ''}</p></div>
  <div class="carte"><b>Facturé à</b><br>${h(fa.client?.nom)}<br>${h(fa.client?.contact || '')}<br>${h(fa.client?.adresse || '')}${fa.client?.siret ? `<br>SIRET ${h(fa.client.siret)}` : ''}</div>
</div>
<table><thead><tr><th>Désignation</th><th class="n">Quantité</th><th class="n">Prix unitaire HT</th><th class="n">Total HT</th></tr></thead>
<tbody>${lignes}<tr class="total"><td colspan="3">Total HT</td><td class="n">${eur(fa.ht)}</td></tr><tr><td colspan="3">TVA</td><td class="n">${eur(0)}</td></tr><tr class="total"><td colspan="3">Net à payer</td><td class="n">${eur(fa.ttc)}</td></tr></tbody></table>
${v.iban ? `<p><b>Règlement par virement</b> — IBAN ${h(v.iban)} — rappel du n° de facture en libellé.</p>` : ''}
<div class="mentions">${(fa.mentions || []).map((m) => `<p>${h(m)}</p>`).join('')}</div>`
  return page(`Facture ${fa.numero || 'brouillon'}`, corps, { pied: `${h(v.nom)} — SIRET ${h(v.siret)} — NDA ${h(v.nda)} — ${h(v.adresse)} — ${h(v.email)}` })
}

/* ---------- Devis (après audit) ---------- */
export function devis(d) {
  const lignes = d.lignes.map((l) => `<tr><td><b>${h(l.designation)}</b>${l.detail ? `<br><small>${h(l.detail)}</small>` : ''}</td><td class="n">${h(l.quantite)} ${h(l.unite)}</td><td class="n">${eur(l.prixUnitaire)}</td><td class="n">${eur(l.quantite * l.prixUnitaire)}</td></tr>`).join('')
  const ht = d.lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0)
  const corps = `
<div class="deux" style="margin-top:14px"><div><h1>Proposition ${h(d.numero || '(brouillon)')}</h1><p>Date : ${dfr(d.date)}<br>Valable jusqu’au : <b>${dfr(d.validite)}</b></p></div>
<div class="carte"><b>Pour</b><br>${h(d.client?.nom)}<br>${h(d.client?.contact || 'Madame, Monsieur')}</div></div>
<h2>Votre contexte</h2><p>${h(d.contexte)}</p>
${d.besoins?.length ? `<h2>Vos besoins, tels que vous les avez exprimés</h2><ul>${d.besoins.map((b) => `<li><b>${h(b.besoin)}</b>${b.citation ? `<blockquote>« ${h(b.citation)} »</blockquote>` : ''}</li>`).join('')}</ul>` : ''}
<h2>Notre proposition</h2>
<table><thead><tr><th>Action</th><th class="n">Quantité</th><th class="n">Prix unitaire HT</th><th class="n">Total HT</th></tr></thead><tbody>${lignes}
<tr class="total"><td colspan="3">Total HT</td><td class="n">${eur(ht)}</td></tr><tr class="total"><td colspan="3">Net à payer (TVA non applicable, art. 293 B du CGI)</td><td class="n">${eur(ht)}</td></tr></tbody></table>
${d.contraintes ? `<h2>Modalités</h2><p>${['dates', 'lieu', 'horaires', 'financement'].filter((k) => d.contraintes[k]).map((k) => `<b>${k[0].toUpperCase() + k.slice(1)}</b> : ${h(d.contraintes[k])}`).join('<br>')}</p>` : ''}
<p>Accessibilité : chaque action est adaptable aux personnes en situation de handicap — référent handicap : Aurélien LUMEKA.<br>Prise en charge possible par votre OPCO : nous préparons le dossier avec vous.</p>
<div class="mentions"><p>Bon pour accord (date, signature, cachet) :</p><div style="height:70px;border:1px dashed #9aa7bd;border-radius:8px"></div>
<p>TVA non applicable, art. 293 B du CGI. Déclaration d’activité n° 04973676397 (préfet de région de La Réunion) — cet enregistrement ne vaut pas agrément de l’État. Organisme certifié Qualiopi n° 25FOR02027.1 au titre des actions de formation.</p></div>`
  return page(`Proposition ${d.numero || ''}`, corps, { pied: 'YEBA FORMATIONS — SIRET 814 622 262 00032 — NDA 04973676397' })
}

/* ---------- Rapport d'évaluation (sondage) ---------- */
export function rapport(a, formation) {
  const marque = !formation?.marqueBlanche
  const i = a.indicateurs
  const kpi = [
    ['Répondants', i.repondants],
    ['Satisfaction', i.satisfaction != null ? i.satisfaction + ' %' : '—'],
    ['Objectifs atteints', i.objectifsAtteints != null ? i.objectifsAtteints + ' %' : '—'],
    ['Recommandation', i.recommandation != null ? i.recommandation + ' %' : i.reussite != null ? i.reussite + ' % réussite' : '—'],
  ]
  const questions = a.questions
    .map((q) => {
      if (q.verbatims) return q.verbatims.length ? `<h3>${h(q.libelle)}</h3>${q.verbatims.map((v) => `<blockquote>${h(v)}</blockquote>`).join('')}` : ''
      if (q.repartition) {
        const tot = q.repartition.reduce((s, r) => s + r.n, 0) || 1
        return `<h3>${h(q.libelle)}${q.moyenne != null ? ` — moyenne ${q.moyenne.toFixed(1)} / 5` : ''}${q.tauxBonnes != null ? ` — ${q.tauxBonnes} % de bonnes réponses` : ''}</h3><table>${q.repartition.map((r) => `<tr><td style="width:38%">${h(r.option)}</td><td><div class="barre"><i style="width:${Math.round((r.n / tot) * 100)}%"></i></div></td><td class="n" style="width:14%">${r.n} (${Math.round((r.n / tot) * 100)} %)</td></tr>`).join('')}</table>`
      }
      if (q.nps !== undefined) return `<h3>${h(q.libelle)}</h3><p>Moyenne ${q.moyenne?.toFixed(1) ?? '—'} / 10 — NPS ${q.nps ?? '—'} — ${q.tauxRecommandation ?? '—'} % recommandent (7 à 10)</p>`
      if (q.oui !== undefined) return `<h3>${h(q.libelle)}</h3><p>${q.oui} oui sur ${q.repondants} (${q.tauxOui ?? 0} %)</p>`
      return ''
    })
    .join('')
  const corps = `<h1 style="margin-top:14px">${h(a.questionnaire.titre)}</h1>
<p>${h(formation?.intitule || '')}${formation?.debut ? ' — ' + dfr(formation.debut) : ''}</p>
<div class="kpi">${kpi.map(([k, v]) => `<div><b>${h(v)}</b>${h(k)}</div>`).join('')}</div>
<h2>Ce qui est à retravailler</h2>${a.aTravailler.length ? `<div class="alerte"><ul>${a.aTravailler.map((x) => `<li>${h(x.libelle)} — ${x.taux} %</li>`).join('')}</ul></div>` : '<p class="ok">Aucun point sous 80 % de satisfaction.</p>'}
<h2>Détail des réponses</h2>${questions}
${a.temoignages.length ? `<h2>Témoignages publiables (consentement recueilli)</h2>${a.temoignages.map((t) => `<blockquote>« ${h(t.texte)} » — ${h(t.auteur)}</blockquote>`).join('')}` : ''}`
  return page(a.questionnaire.titre, corps, { marque, pied: `Rapport généré le ${dfr(new Date().toISOString().slice(0, 10))} — preuve RNQ indicateurs 11 et 30${marque ? ' — YEBA FORMATIONS' : ''}` })
}

/* ---------- Dossier pédagogique (séquençage) ---------- */
export function dossierPedagogique(s, formation) {
  const r = s.resultat
  const marque = !formation?.marqueBlanche
  const obj = r.objectifs.map((o) => `<tr><td><b>${h(o.code)}</b></td><td>${h(o.libelle)}</td><td>${h(o.niveauBloom)}</td><td>${h(o.critere)}</td></tr>`).join('')
  const prog = r.progression.map((p) => `<tr><td>${h(p.sequence)}</td><td><b>${h(p.titre)}</b><br><small>${h((p.objectifs || []).join(', '))} — ${h(p.dureeMinutes)} min</small></td><td><b>Énactif</b> : ${h(p.bruner?.enactif)}<br><b>Iconique</b> : ${h(p.bruner?.iconique)}<br><b>Symbolique</b> : ${h(p.bruner?.symbolique)}<br><b>Étayage</b> : ${h(p.bruner?.etayage)}</td><td>${h(p.methode)}<br><small>${h(p.evaluation)}</small></td></tr>`).join('')
  const deroule = r.deroule.map((j) => `<h3>Jour ${h(j.jour)} — ${h(j.theme)}</h3><table><thead><tr><th>Horaire</th><th>Séquence</th><th>Ce que fait le formateur</th><th>Ce que font les apprenants</th><th>Matériel</th></tr></thead><tbody>${(j.creneaux || []).map((c) => `<tr><td class="n">${h(c.debut)}–${h(c.fin)}</td><td><b>${h(c.titre)}</b><br><small>${h(c.type)}${c.objectif ? ' · ' + h(c.objectif) : ''}</small></td><td>${h(c.consigneFormateur)}</td><td>${h(c.activiteApprenants)}</td><td>${h(c.materiel)}</td></tr>`).join('')}</tbody></table>`).join('')
  const grille = r.grille.map((g) => `<tr><td><b>${h(g.objectif)}</b> ${h(g.critere)}</td><td>${h(g.indicateurs?.non_acquis)}</td><td>${h(g.indicateurs?.en_cours)}</td><td>${h(g.indicateurs?.acquis)}</td><td>${h(g.indicateurs?.expert)}</td></tr>`).join('')
  const quiz = r.quiz.map((q, i) => `<p><b>${i + 1}. ${h(q.libelle)}</b><br>${q.options.map((o, k) => `${'ABCD'[k]}. ${h(o)}`).join('<br>')}</p>`).join('')
  const corrige = r.quiz.map((q, i) => `<p><b>${i + 1}. ${'ABCD'[q.bonne]}</b> — ${h(q.explication)}</p>`).join('')
  const sources = r.sources.map((x) => `<li>${h(x.auteur)} (${h(x.annee ?? 's. d.')}). <i>${h(x.titre)}</i>. ${h(x.url)} ${x.verifiee && x.recente ? '✅ vérifiée' : `⚠ ${h(x.motif)}`}</li>`).join('')
  const corps = `<h1 style="margin-top:14px">${h(formation?.intitule || s.intitule)}</h1>
<p>${r.referentiel?.code ? `Référentiel : ${h(r.referentiel.type)} ${h(r.referentiel.code)} — ${h(r.referentiel.intitule || '')}` : ''}</p>
${r.alertes.length ? `<div class="alerte"><b>À vérifier</b><ul>${r.alertes.map((a) => `<li>${h(a)}</li>`).join('')}</ul></div>` : ''}
<h2>1. Objectifs pédagogiques (Bloom, SMART)</h2><table><thead><tr><th>Code</th><th>Objectif</th><th>Niveau de Bloom</th><th>Critère de réussite</th></tr></thead><tbody>${obj}</tbody></table>
<h2>2. Progression pédagogique — processus de Bruner</h2><table><thead><tr><th>#</th><th>Séquence</th><th>Énactif → iconique → symbolique</th><th>Méthode active / évaluation</th></tr></thead><tbody>${prog}</tbody></table>
<h2>3. Déroulé pédagogique (descriptif journalier du formateur)</h2>${deroule}
<h2>4. Grille critériée</h2><table><thead><tr><th>Objectif / critère</th><th>Non acquis</th><th>En cours</th><th>Acquis</th><th>Expert</th></tr></thead><tbody>${grille}</tbody></table>
<h2>5. Activités et exercices</h2>${r.activites.map((a) => `<h3>${h(a.titre)} (${h(a.objectif)}, ${h(a.dureeMinutes)} min)</h3><p>${h(a.consigne)}</p><ol>${(a.deroulement || []).map((x) => `<li>${h(x)}</li>`).join('')}</ol><p><b>Livrable</b> : ${h(a.livrable)}${a.exemple974 ? `<br><b>Exemple réunionnais</b> : ${h(a.exemple974)}` : ''}</p>`).join('')}
<h2>6. Quiz d’évaluation des acquis (10 questions)</h2>${quiz}
<h2 style="page-break-before:always">Corrigé du quiz</h2>${corrige}
<h2>7. Sources</h2><ul>${sources}</ul>`
  return page(`Dossier pédagogique — ${formation?.intitule || s.intitule}`, corps, { marque, pied: marque ? 'YEBA FORMATIONS — ingénierie pédagogique' : '' })
}

/** PDF via Chromium (Playwright) si présent sur le serveur ; sinon null (le navigateur imprime). */
export async function versPdf(contenuHtml) {
  try {
    const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'))
    const nav = await chromium.launch({ args: ['--no-sandbox'] })
    try {
      const p = await nav.newPage({ javaScriptEnabled: false })
      await p.route('**/*', (r) => (r.request().url().startsWith('data:') || r.request().url() === 'about:blank' ? r.continue() : r.abort()))
      await p.setContent(contenuHtml, { waitUntil: 'load' })
      return await p.pdf({ format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' } })
    } finally {
      await nav.close()
    }
  } catch {
    return null
  }
}
