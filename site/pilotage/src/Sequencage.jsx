import { useState } from 'react'
import { ArrowLeft, Upload, Sparkles, FileText, FileDown, CheckCircle2, AlertTriangle, ExternalLink, Wand2, Copy, Loader2, Presentation } from 'lucide-react'
import { api, ouvrirDocument, telecharger } from './api.js'
import { genererDocx } from '../../espace/src/word.js'
import { Chargement, Erreur, Champ, useAction, useCharger, useNotifier, Loi } from './ui.jsx'

const BLOOM_COULEUR = { 'se souvenir': '', comprendre: '', appliquer: 'orange', analyser: 'orange', évaluer: 'rouge', créer: 'rouge' }

/** Dossier Word modifiable : progression, déroulé, positionnement, grille, activités, quiz et corrigé. */
async function exporterWord(s, formation) {
  const r = s.resultat
  const marque = !formation?.marqueBlanche
  const fichier = await genererDocx({
    titre: `Dossier pédagogique — ${formation?.intitule || s.intitule}`,
    organisme: marque ? { nom: 'YEBA FORMATIONS', siret: '814 622 262 00032', nda: '04973676397', prefecture: 'préfet de région de La Réunion' } : {},
    blocs: [
      { h1: formation?.intitule || s.intitule },
      ...(r.alertes.length ? [{ encadre: 'À vérifier : ' + r.alertes.join(' · ') }] : []),
      { h2: '1. Objectifs pédagogiques (Bloom, SMART)' },
      { table: { entetes: ['Code', 'Objectif', 'Bloom', 'Critère de réussite'], largeurs: [8, 47, 15, 30], lignes: r.objectifs.map((o) => [o.code, o.libelle, o.niveauBloom, o.critere]) } },
      { h2: '2. Progression — processus de Bruner' },
      { table: { entetes: ['#', 'Séquence', 'Énactif → iconique → symbolique', 'Méthode / évaluation'], largeurs: [5, 25, 45, 25], lignes: r.progression.map((p) => [String(p.sequence), `${p.titre}\n${(p.objectifs || []).join(', ')} — ${p.dureeMinutes} min`, `Énactif : ${p.bruner?.enactif || ''}\nIconique : ${p.bruner?.iconique || ''}\nSymbolique : ${p.bruner?.symbolique || ''}\nÉtayage : ${p.bruner?.etayage || ''}`, `${p.methode || ''}\n${p.evaluation || ''}`]) } },
      { saut: true },
      { h2: '3. Déroulé pédagogique journalier' },
      ...r.deroule.flatMap((j) => [{ h3: `Jour ${j.jour} — ${j.theme}` }, { table: { entetes: ['Horaire', 'Séquence', 'Formateur', 'Apprenants', 'Matériel'], largeurs: [12, 20, 27, 27, 14], lignes: (j.creneaux || []).map((c) => [`${c.debut}–${c.fin}`, `${c.titre}\n${c.type}${c.objectif ? ' · ' + c.objectif : ''}`, c.consigneFormateur, c.activiteApprenants, c.materiel]) } }]),
      { saut: true },
      { h2: '4. Questionnaire de positionnement' },
      ...r.positionnement.flatMap((q, i) => [{ gras: `${i + 1}. ${q.libelle}` }, ...q.options.map((o) => ({ case: o }))]),
      { h2: '5. Grille critériée' },
      { table: { entetes: ['Objectif / critère', 'Non acquis', 'En cours', 'Acquis', 'Expert'], lignes: r.grille.map((g) => [`${g.objectif} — ${g.critere}`, g.indicateurs?.non_acquis, g.indicateurs?.en_cours, g.indicateurs?.acquis, g.indicateurs?.expert]) } },
      { h2: '6. Activités et exercices' },
      ...r.activites.flatMap((a) => [{ h3: `${a.titre} (${a.objectif}, ${a.dureeMinutes} min)` }, { p: a.consigne }, ...(a.deroulement || []).map((x) => ({ num: x })), { p: `Livrable : ${a.livrable}` }, ...(a.exemple974 ? [{ encadre: `Exemple réunionnais : ${a.exemple974}` }] : [])]),
      { saut: true },
      { h2: '7. Quiz (10 questions)' },
      ...r.quiz.flatMap((q, i) => [{ gras: `${i + 1}. ${q.libelle}` }, ...q.options.map((o, k) => ({ p: `${'ABCD'[k]}. ${o}` }))]),
      { saut: true },
      { h2: 'Corrigé' },
      ...r.quiz.map((q, i) => ({ p: `${i + 1}. ${'ABCD'[q.bonne]} — ${q.explication}` })),
      { h2: 'Sources' },
      ...r.sources.map((x) => ({ li: `${x.auteur} (${x.annee ?? 's. d.'}). ${x.titre}. ${x.url} — ${x.verifiee && x.recente ? 'vérifiée' : 'À VÉRIFIER : ' + x.motif}` })),
    ],
  })
  telecharger({ fichier, nom: `dossier-pedagogique-${(formation?.intitule || s.intitule || 'formation').slice(0, 40)}.docx` })
}

function Resultat({ id, aller }) {
  const s = useCharger(() => api.sequencage(id), [id])
  const [agir, occupe] = useAction()
  const notifier = useNotifier()
  if (s.charge && !s.donnees) return <Chargement />
  if (s.erreur) return <Erreur texte={s.erreur} />
  const x = s.donnees
  const r = x.resultat
  const commandePpt = `Avec le skill yeba-powerpoint, produis le PowerPoint animé de la formation « ${x.intitule} » à partir de ce séquençage : ${r.objectifs.length} objectifs (${r.objectifs.map((o) => o.code + ' ' + o.libelle).join(' ; ')}), progression en ${r.progression.length} séquences, quiz de 10 questions intégré avec réponses à la diapositive suivante. Horaires et pauses : ceux du déroulé, sans en ajouter.`
  return (
    <>
      <button className="bouton discret" onClick={() => aller('sequencage')}><ArrowLeft /> Séquençages</button>
      <div className="entete">
        <div><h1>{x.intitule}</h1><div className="filet-or" /><p>{r.referentiel?.type} {r.referentiel?.code} {r.referentiel?.intitule ? `— ${r.referentiel.intitule}` : ''}</p></div>
        <div className="boutons"><Loi>IA Act : aide à la conception, validée par le formateur</Loi></div>
      </div>
      {r.alertes.map((a, i) => <div key={i} className="alerte orange"><AlertTriangle aria-hidden /> {a}</div>)}
      <section className="carte">
        <div className="boutons">
          <button className="bouton" onClick={() => ouvrirDocument(`/api/pilotage/sequencages/${x.id}/document`)}><FileText /> Dossier (aperçu / PDF)</button>
          <button className="bouton secondaire" onClick={() => exporterWord(x, null).catch((e) => notifier(e.message, true))}><FileDown /> Word modifiable</button>
          {x.formation && <button className="bouton or" disabled={occupe} onClick={async () => confirm('Appliquer à la formation ? Les objectifs seront remplacés, le quiz et le questionnaire de positionnement seront créés.') && (await agir(() => api.appliquer(x.id), 'Appliqué : objectifs, quiz et positionnement prêts.')) && aller('formations', x.formation + ':questionnaires')}><Wand2 /> Appliquer à la formation</button>}
          <button className="bouton secondaire" onClick={() => navigator.clipboard.writeText(commandePpt).then(() => notifier('Commande copiée : collez-la dans Claude (skill yeba-powerpoint).'))}><Presentation /> PowerPoint animé</button>
        </div>
      </section>

      <section className="carte">
        <h2>Objectifs pédagogiques</h2>
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
          <thead><tr><th>Code</th><th>Objectif</th><th>Bloom</th><th>SMART</th><th>Critère</th></tr></thead>
          <tbody>{r.objectifs.map((o) => (
            <tr key={o.code}><td><strong>{o.code}</strong></td><td>{o.libelle}</td><td><span className={'etiquette ' + (BLOOM_COULEUR[o.niveauBloom] || '')}>{o.niveauBloom}</span></td>
              <td><small>{Object.entries(o.smart || {}).map(([k, v]) => <div key={k}><strong>{k[0].toUpperCase()}</strong> {v}</div>)}</small></td><td>{o.critere}</td></tr>
          ))}</tbody>
        </table></div>
      </section>

      <section className="carte">
        <h2>Progression (Bruner : énactif → iconique → symbolique)</h2>
        {r.progression.map((p, i) => (
          <details key={i} style={{ borderBottom: '1px solid var(--trait)', padding: '10px 0' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{p.sequence}. {p.titre} <span className="etiquette">{p.dureeMinutes} min</span> <small>{(p.objectifs || []).join(', ')}</small></summary>
            <ul>
              <li><strong>Énactif (faire)</strong> : {p.bruner?.enactif}</li>
              <li><strong>Iconique (voir)</strong> : {p.bruner?.iconique}</li>
              <li><strong>Symbolique (nommer)</strong> : {p.bruner?.symbolique}</li>
              <li><strong>Étayage</strong> : {p.bruner?.etayage}</li>
              <li><strong>Méthode</strong> : {p.methode} · <strong>Évaluation</strong> : {p.evaluation}</li>
            </ul>
          </details>
        ))}
      </section>

      <section className="carte">
        <h2>Déroulé journalier</h2>
        {r.deroule.map((j) => (
          <div key={j.jour} style={{ marginBottom: 16 }}>
            <h3>Jour {j.jour} — {j.theme}</h3>
            <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
              <thead><tr><th>Horaire</th><th>Séquence</th><th>Formateur</th><th>Apprenants</th></tr></thead>
              <tbody>{(j.creneaux || []).map((c, k) => <tr key={k} style={c.type === 'pause' ? { background: 'var(--or-pale)' } : undefined}><td className="nombre">{c.debut}–{c.fin}</td><td><strong>{c.titre}</strong><br /><small>{c.type}</small></td><td>{c.consigneFormateur}</td><td>{c.activiteApprenants}</td></tr>)}</tbody>
            </table></div>
          </div>
        ))}
      </section>

      <div className="grille g2">
        <section className="carte"><h2>Positionnement ({r.positionnement.length})</h2><ol>{r.positionnement.map((q, i) => <li key={i}>{q.libelle}</li>)}</ol></section>
        <section className="carte"><h2>Quiz ({r.quiz.length}/10)</h2><ol>{r.quiz.map((q, i) => <li key={i}>{q.libelle} <small style={{ color: 'var(--vert)' }}>→ {q.options[q.bonne]}</small></li>)}</ol></section>
      </div>

      <section className="carte">
        <div className="carte-titre"><h2>Sources</h2><span className="etiquette">vérifiées automatiquement</span></div>
        <ul>{r.sources.map((x, i) => (
          <li key={i} style={{ marginBottom: 6 }}>
            {x.verifiee && x.recente ? <CheckCircle2 size={16} color="var(--vert)" aria-label="vérifiée" /> : <AlertTriangle size={16} color="var(--orange)" aria-label="à vérifier" />} {x.auteur} ({x.annee ?? 's. d.'}). <em>{x.titre}</em>{' '}
            {/^https:\/\//.test(x.url) && <a href={x.url} target="_blank" rel="noopener noreferrer">ouvrir <ExternalLink size={14} /></a>} {x.motif && <span className="etiquette orange">{x.motif}</span>}
          </li>
        ))}</ul>
      </section>
    </>
  )
}

export default function Sequencage({ cible, aller, services }) {
  const l = useCharger(() => (cible ? Promise.resolve(null) : Promise.all([api.sequencages(), api.formations()])), [cible])
  const [agir, occupe] = useAction()
  const [extraction, setExtraction] = useState(false)
  const [d, setD] = useState({ texte: '', nomFichier: '', formation: '', intitule: '', public: '', niveau: '', heures: '', jours: '', horaires: '', pauses: '' })
  if (cible) return <Resultat id={cible} aller={aller} />
  if (l.charge && !l.donnees) return <Chargement />
  const [liste, formations] = l.donnees || [[], []]
  const lire = async (fichier) => {
    if (!fichier) return
    if (fichier.size > 25 * 1024 * 1024) return alert('Fichier trop lourd (25 Mo maximum).')
    setExtraction(true)
    const r = await agir(() => api.extraire(fichier), (x) => `${x.caracteres.toLocaleString('fr-FR')} caractères lus.`)
    setExtraction(false)
    if (r) setD((x) => ({ ...x, texte: r.texte, nomFichier: fichier.name, intitule: x.intitule || fichier.name.replace(/\.[a-z]+$/i, '') }))
  }
  const choisirFormation = (id) => {
    const f = formations.find((x) => x.id === id)
    setD((x) => ({ ...x, formation: id, intitule: f?.intitule || x.intitule, heures: f?.heures || x.heures, jours: f?.jours?.length || x.jours }))
  }
  return (
    <>
      <div className="entete">
        <div><h1>Séquençage pédagogique</h1><div className="filet-or" /><p>Déposez un REAC, RC/RE, fiche RNCP ou RS, syllabus, contrat ou lettre de mission (Word, PDF, Excel) : objectifs, progression, déroulé, positionnement, quiz, grille et activités.</p></div>
        <Loi>RGPD : noms et e-mails masqués avant l’IA</Loi>
      </div>
      {!services?.ia && <div className="alerte rouge">L’IA n’est pas configurée sur le serveur (ANTHROPIC_API_KEY pour Claude).</div>}
      <form className="carte" onSubmit={async (e) => { e.preventDefault(); const r = await agir(() => api.sequencer({ ...d, heures: Number(d.heures) || undefined, jours: Number(d.jours) || undefined }), 'Séquençage terminé : relisez-le.'); if (r) aller('sequencage', r.id) }}>
        <label className={'zone-depot' + (extraction ? ' active' : '')} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); lire(e.dataTransfer.files[0]) }}>
          {extraction ? <Loader2 className="tourne" size={36} /> : <Upload size={36} color="var(--bleu)" aria-hidden />}
          <p style={{ margin: '8px 0 0', fontWeight: 700 }}>{d.nomFichier || 'Glissez le document ici, ou cliquez pour le choisir'}</p>
          <small>Word (.docx), PDF, Excel (.xlsx), PowerPoint (.pptx), texte</small>
          <input className="visuellement-cache" type="file" accept=".docx,.pdf,.xlsx,.pptx,.txt,.md,.csv" onChange={(e) => lire(e.target.files[0])} />
        </label>
        <Champ label="Ou collez le texte du référentiel" id="sq-txt" aide={d.texte ? `${d.texte.length.toLocaleString('fr-FR')} caractères` : ''}><textarea id="sq-txt" rows={5} value={d.texte} onChange={(e) => setD({ ...d, texte: e.target.value })} /></Champ>
        <div className="grille g2">
          <Champ label="Formation concernée (facultatif)" id="sq-f"><select id="sq-f" value={d.formation} onChange={(e) => choisirFormation(e.target.value)}><option value="">— aucune —</option>{formations.filter((f) => f.statut !== 'annulee').map((f) => <option key={f.id} value={f.id}>{f.intitule}</option>)}</select></Champ>
          <Champ label="Intitulé *" id="sq-i"><input id="sq-i" type="text" required value={d.intitule} onChange={(e) => setD({ ...d, intitule: e.target.value })} /></Champ>
          <Champ label="Public" id="sq-p" aide="Ex. : managers de proximité, débutants en informatique"><input id="sq-p" type="text" value={d.public} onChange={(e) => setD({ ...d, public: e.target.value })} /></Champ>
          <Champ label="Niveau" id="sq-n"><input id="sq-n" type="text" value={d.niveau} onChange={(e) => setD({ ...d, niveau: e.target.value })} /></Champ>
        </div>
        <div className="grille g4">
          <Champ label="Durée (heures) *" id="sq-h"><input id="sq-h" type="number" min="1" required value={d.heures} onChange={(e) => setD({ ...d, heures: e.target.value })} /></Champ>
          <Champ label="Nombre de jours *" id="sq-j"><input id="sq-j" type="number" min="1" required value={d.jours} onChange={(e) => setD({ ...d, jours: e.target.value })} /></Champ>
          <Champ label="Horaires *" id="sq-ho" aide="Ex. : 8h30-12h / 13h-16h30"><input id="sq-ho" type="text" required value={d.horaires} onChange={(e) => setD({ ...d, horaires: e.target.value })} /></Champ>
          <Champ label="Pauses *" id="sq-pa" aide="Ex. : 10h15 (15 min), 15h (15 min)"><input id="sq-pa" type="text" required value={d.pauses} onChange={(e) => setD({ ...d, pauses: e.target.value })} /></Champ>
        </div>
        <p style={{ color: 'var(--gris)' }}>Horaires et pauses sont imposés tels quels au déroulé : ils ne sont jamais supposés. Comptez 1 à 3 minutes de traitement.</p>
        <button className="bouton or" disabled={occupe || !services?.ia || d.texte.length < 300}>{occupe ? <Loader2 className="tourne" /> : <Sparkles />} Séquencer</button>
      </form>
      {liste.length > 0 && (
        <section className="carte">
          <h2>Séquençages précédents</h2>
          <table><tbody>{liste.map((s) => <tr key={s.id} onClick={() => aller('sequencage', s.id)} style={{ cursor: 'pointer' }}><td><strong>{s.intitule}</strong></td><td>{s.resultat?.objectifs?.length} objectifs · {s.resultat?.quiz?.length} questions</td><td>{(s.cree || '').slice(0, 10)}</td></tr>)}</tbody></table>
        </section>
      )}
    </>
  )
}
