import { useState } from 'react'
import { ArrowLeft, Plus, Camera, CheckCircle2, Circle, QrCode, Radio, Mail, BarChart3, Link2, UserPlus, UserMinus, Video, Receipt, ClipboardList, AlertTriangle, ShieldAlert, Trash2, Download, CameraOff, PenLine } from 'lucide-react'
import { api, dateFr, qrEnImage, qrPng, qrSvg } from './api.js'
import { Chargement, Erreur, Modale, Champ, useAction, useCharger, useNotifier, Loi } from './ui.jsx'
import FormationFiche from './FormationFiche.jsx'
import Salle from './Salle.jsx'
import Analyse from './Analyse.jsx'
import OngletDocuments from './Documents.jsx'
import OngletParcours from './Parcours.jsx'

const STATUTS = { fait: 'Fait', en_retard: 'En retard', aujourdhui: 'Aujourd’hui', a_venir: 'À venir', a_dater: 'Dates manquantes' }

/* ---------- Qualiopi : la super-secrétaire ---------- */
function OngletQualiopi({ f, recharger }) {
  const [agir] = useAction()
  const c = f.controle
  return (
    <section className="carte">
      <div className="carte-titre">
        <h2><ClipboardList aria-hidden /> Pièces et preuves — {c.score} %</h2>
        <span className={'etiquette ' + (c.bloquants.length ? 'rouge' : c.retards.length ? 'orange' : 'vert')}>{c.bloquants.length ? `${c.bloquants.length} bloquant(s)` : c.retards.length ? `${c.retards.length} en retard` : 'en ordre'}</span>
      </div>
      <div className={'progression' + (c.score === 100 ? ' or' : '')} style={{ marginBottom: 12 }} aria-hidden><div style={{ width: `${c.score}%` }} /></div>
      {c.alertes.map((a, i) => <div key={i} className="alerte orange"><AlertTriangle aria-hidden /> {a}</div>)}
      {c.lignes.map((l) => (
        <div className="piece" key={l.cle}>
          <span className={'statut-rond ' + l.statut} aria-hidden />
          <div>
            <strong>{l.libelle}</strong>{l.bloquant && !l.fait && <span className="etiquette rouge" style={{ marginLeft: 8 }}>obligatoire</span>}
            <div style={{ fontSize: '0.88rem', color: 'var(--gris)' }}>
              {STATUTS[l.statut]}{l.echeance ? ` · échéance ${dateFr(l.echeance, { day: 'numeric', month: 'short' })}` : ''}{l.date ? ` · fait le ${dateFr(l.date, { day: 'numeric', month: 'short' })}` : ''} · {l.base}{l.note ? ` · ${l.note}` : ''}
            </div>
          </div>
          <button className={'bouton petit ' + (l.fait ? 'secondaire' : '')} onClick={async () => (await agir(() => api.piece(f.id, l.cle, !l.fait, l.note))) && recharger()} aria-pressed={l.fait}>
            {l.fait ? <CheckCircle2 size={18} /> : <Circle size={18} />} {l.fait ? 'Fait' : 'Marquer fait'}
          </button>
        </div>
      ))}
    </section>
  )
}

/* ---------- Stagiaires : jamais de rattachement silencieux ---------- */
function OngletStagiaires({ f, recharger }) {
  const [agir, occupe] = useAction()
  const [p, setP] = useState({ nom: '', email: '', telephone: '', entreprise: '' })
  const [question, setQuestion] = useState(null)
  const inscrire = async (extra = {}) => {
    const r = await agir(() => api.inscrire(f.id, { ...p, ...extra }))
    if (!r) return
    if (r.aConfirmer) return setQuestion(r)
    setQuestion(null)
    setP({ nom: '', email: '', telephone: '', entreprise: '' })
    recharger()
  }
  return (
    <>
      <section className="carte">
        <div className="carte-titre"><h2><UserPlus aria-hidden /> Inscrire un stagiaire</h2><Loi>RGPD : minimisation</Loi></div>
        <form className="grille g4" onSubmit={(e) => { e.preventDefault(); inscrire() }}>
          <Champ label="Prénom Nom *" id="st-nom"><input id="st-nom" type="text" required minLength={3} value={p.nom} onChange={(e) => setP({ ...p, nom: e.target.value })} /></Champ>
          <Champ label="E-mail" id="st-mail" aide="Pour l’évaluation à froid"><input id="st-mail" type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></Champ>
          <Champ label="Téléphone" id="st-tel"><input id="st-tel" type="tel" value={p.telephone} onChange={(e) => setP({ ...p, telephone: e.target.value })} /></Champ>
          <Champ label="Entreprise" id="st-ent"><input id="st-ent" type="text" value={p.entreprise} onChange={(e) => setP({ ...p, entreprise: e.target.value })} /></Champ>
          <div><button className="bouton" disabled={occupe}><Plus /> Inscrire</button></div>
        </form>
      </section>
      <section className="carte">
        <h2>{f.personnes.length} stagiaire{f.personnes.length > 1 ? 's' : ''}</h2>
        <p className="aide-texte">Droit à l’image : l’autorisation signée part avec le pack d’accueil. Un refus est un droit (RGPD art. 7, Code civil art. 9) : la personne n’est ni photographiée ni filmée, ou floutée, et rien ne change pour elle.</p>
        {f.personnes.length ? (
          <table><thead><tr><th>Nom</th><th>E-mail</th><th>Entreprise</th><th>Photos / vidéos</th><th></th></tr></thead>
            <tbody>{f.personnes.map((x) => (
              <tr key={x.id}><td><strong>{x.nom}</strong></td><td>{x.email || <span className="etiquette orange">à demander</span>}</td><td>{x.entreprise}</td>
                <td>
                  <select aria-label={'Droit à l’image de ' + x.nom} value={x.image || ''} disabled={occupe} onChange={async (e) => (await agir(() => api.droitImage(x.id, e.target.value || null), e.target.value === 'refus' ? `${x.nom} : PAS de photo ni de vidéo. Signalé sur l’émargement.` : 'Droit à l’image enregistré.')) && recharger()}>
                    <option value="">Non recueilli</option><option value="accord">Accord signé (publication possible)</option><option value="interne">Accord usage interne (aucune publication)</option><option value="refus">Refus : ne pas filmer</option>
                  </select>
                  {x.image === 'refus' && <span className="etiquette rouge" style={{ marginLeft: 6 }}><CameraOff size={14} /> pas de photo</span>}
                  {x.image === 'interne' && <span className="etiquette orange" style={{ marginLeft: 6 }}>ne pas publier</span>}
                </td>
                <td><button className="bouton discret petit" aria-label={'Retirer ' + x.nom} onClick={async () => confirm(`Retirer ${x.nom} de cette formation ? (la fiche reste dans les autres formations)`) && (await agir(() => api.desinscrire(f.id, x.id))) && recharger()}><UserMinus size={18} /></button></td></tr>
            ))}</tbody></table>
        ) : <p className="vide">Aucun stagiaire inscrit.</p>}
      </section>
      {question && (
        <Modale titre="Est-ce la même personne ?" onFermer={() => setQuestion(null)}>
          <p>Tu inscris <strong>{p.nom}</strong>. Une fiche existante lui ressemble. Je ne rattache rien sans ton accord : les stagiaires d’une formation n’apparaissent jamais dans une autre à ton insu.</p>
          {question.aConfirmer.map((c) => (
            <div key={c.personne.id} className="carte" style={{ marginBottom: 12 }}>
              <strong>{c.personne.nom}</strong> {c.personne.entreprise && `— ${c.personne.entreprise}`}
              <div style={{ color: 'var(--gris)', fontSize: '0.9rem' }}>Inscrit(e) en : {c.personne.formations.join(', ') || 'aucune formation'} · {c.raisons.join(', ')} <span className={'etiquette ' + (c.certitude === 'forte' ? 'rouge' : 'orange')}>ressemblance {c.certitude}</span></div>
              <button className="bouton petit" style={{ marginTop: 8 }} onClick={() => inscrire({ personneId: c.personne.id })}>Oui, c’est {c.personne.nom.split(' ')[0]} : rattacher sa fiche</button>
            </div>
          ))}
          <button className="bouton secondaire" onClick={() => inscrire({ nouvelle: true })}>Non, c’est quelqu’un d’autre : créer une nouvelle fiche</button>
        </Modale>
      )}
    </>
  )
}

/* ---------- Émargement : photo, scan ou capture d'écran ---------- */
function OngletEmargement({ f, recharger }) {
  const [agir, occupe] = useAction()
  // Pointage : cochés par défaut ; décocher les absents AVANT de photographier la feuille (transmis ensuite à Airtable).
  const [absents, setAbsents] = useState([])
  const personnes = f.personnes || []
  const envoyer = async (date, demi, fichier) => {
    if (!fichier) return
    if (fichier.size > 8 * 1024 * 1024) return alert('Fichier trop lourd (8 Mo maximum).')
    const presents = personnes.length ? personnes.map((p) => p.id).filter((id) => !absents.includes(id)) : null
    ;(await agir(() => api.emarger(f.id, date, demi, fichier, presents), 'Émargement enregistré, empreinte ajoutée au journal de preuves.')) && recharger()
  }
  const jours = (f.jours || []).filter((j) => !j.absente)
  if (!jours.length) return <p className="vide">Ajoute les journées dans l’onglet Infos.</p>
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Camera aria-hidden /> Émargement par demi-journée</h2><Loi>RGPD : position GPS retirée des photos</Loi></div>
      {personnes.some((p) => p.image === 'refus') && <div className="alerte rouge" role="alert"><CameraOff aria-hidden /> <strong>Ne pas photographier ni filmer :</strong> {personnes.filter((p) => p.image === 'refus').map((p) => p.nom).join(', ')}. Cadre la feuille d’émargement, pas les visages.</div>}
      {personnes.some((p) => p.image === 'interne') && <div className="alerte orange">Photos possibles mais <strong>aucune publication</strong> (site, réseaux, plaquettes) pour : {personnes.filter((p) => p.image === 'interne').map((p) => p.nom).join(', ')}.</div>}
      {personnes.some((p) => !p.image) && <div className="alerte orange">Droit à l’image non recueilli pour : {personnes.filter((p) => !p.image).map((p) => p.nom).join(', ')} (onglet Stagiaires). Sans accord signé, pas de photo ni de vidéo d’eux.</div>}
      <p style={{ color: 'var(--gris)' }}>Deux façons d’émarger, au choix : <strong>chaque stagiaire signe sur son téléphone</strong> (son espace personnel, lien dans l’onglet « À faire faire »), ou tu <strong>photographies la feuille papier</strong>. Sur téléphone, le bouton ouvre l’appareil photo. Une capture d’écran ou un PDF signé conviennent aussi. Chaque fichier reçoit une empreinte numérique horodatée (preuve opposable).</p>
      {personnes.length > 0 && (
        <fieldset style={{ border: '1px solid var(--trait)', borderRadius: 12, padding: '10px 16px', marginBottom: 16 }}>
          <legend><strong>Qui est présent ?</strong> (décochez les absents avant la photo)</legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 22px' }}>
            {personnes.map((p) => (
              <label key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '1.1rem', minHeight: 44 }}>
                <input type="checkbox" style={{ width: 24, height: 24 }} checked={!absents.includes(p.id)} onChange={(e) => setAbsents(e.target.checked ? absents.filter((x) => x !== p.id) : [...absents, p.id])} /> {p.nom}
              </label>
            ))}
          </div>
          <small style={{ color: 'var(--gris)' }}>Le pointage part dans Airtable (PRÉSENCES & ÉMARGEMENTS) quand tu cliques sur « Envoyer vers Airtable » ; la photo et les signatures restent sur le serveur (UE).</small>
        </fieldset>
      )}
      <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
        <thead><tr><th>Jour</th><th>Matin</th><th>Après-midi</th></tr></thead>
        <tbody>{jours.map((j) => (
          <tr key={j.date}>
            <td><strong>{dateFr(j.date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><br /><small>{j.debut || '?'}–{j.fin || '?'}</small></td>
            {['matin', 'apres-midi'].map((demi) => {
              const fichiers = f.emargements.filter((e) => e.date === j.date && (e.demi === demi || e.demi === 'journee'))
              const signes = (f.emargementsE || []).filter((e) => e.date === j.date && e.demi === demi)
              return (
                <td key={demi}>
                  <div style={{ marginBottom: 6 }} title={signes.map((e) => `${e.nom} à ${e.heure}`).join('\n')}>
                    <span className={'etiquette ' + (personnes.length && signes.length >= personnes.length ? 'vert' : signes.length ? 'orange' : '')}><PenLine size={14} /> {signes.length}/{personnes.length} signé(s) en ligne</span>
                    {signes.length > 0 && <small style={{ display: 'block', color: 'var(--gris)' }}>{signes.map((e) => `${e.nom} (${e.heure})`).join(', ')}</small>}
                  </div>
                  {fichiers.map((e) => <a key={e.id} href={`/api/pilotage/fichiers/${e.id}`} target="_blank" rel="noopener noreferrer" className="etiquette vert" style={{ marginRight: 6 }}><CheckCircle2 size={14} /> preuve{e.presents ? ` · ${e.presents.length} présent(s)` : ''}</a>)}
                  <label className="bouton secondaire petit" style={{ display: 'inline-flex' }}>
                    <Camera size={16} /> {fichiers.length ? 'Ajouter' : 'Photographier'}
                    <input className="visuellement-cache" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" disabled={occupe} onChange={(e) => envoyer(j.date, demi, e.target.files[0])} />
                  </label>
                </td>
              )
            })}
          </tr>
        ))}</tbody>
      </table></div>
    </section>
  )
}

/* ---------- Questionnaires, QR codes et salle en direct ---------- */
function QuizEditeur({ onCreer }) {
  const nouvelle = () => ({ libelle: '', options: ['', '', '', ''], bonne: 0, explication: '' })
  const [qs, setQs] = useState([nouvelle()])
  const maj = (i, m) => setQs(qs.map((q, n) => (n === i ? { ...q, ...m } : q)))
  return (
    <form onSubmit={(e) => { e.preventDefault(); onCreer(qs.map((q) => ({ ...q, options: q.options.filter(Boolean) }))) }}>
      <p style={{ color: 'var(--gris)' }}>Astuce : le module Séquençage produit les 10 questions automatiquement à partir du référentiel.</p>
      {qs.map((q, i) => (
        <fieldset key={i} className="carte" style={{ marginBottom: 10 }}>
          <legend style={{ fontWeight: 700 }}>Question {i + 1}</legend>
          <Champ label="Énoncé" id={`qz-${i}`}><input id={`qz-${i}`} type="text" required value={q.libelle} onChange={(e) => maj(i, { libelle: e.target.value })} /></Champ>
          {q.options.map((o, k) => (
            <div key={k} className="boutons" style={{ marginBottom: 6 }}>
              <input type="radio" name={`bonne-${i}`} checked={q.bonne === k} onChange={() => maj(i, { bonne: k })} aria-label={`Réponse ${String.fromCharCode(65 + k)} correcte`} style={{ width: 22, height: 22 }} />
              <input type="text" aria-label={`Choix ${String.fromCharCode(65 + k)}`} placeholder={`Choix ${String.fromCharCode(65 + k)}`} value={o} required={k < 2} onChange={(e) => maj(i, { options: q.options.map((x, z) => (z === k ? e.target.value : x)) })} style={{ flex: 1 }} />
            </div>
          ))}
          <Champ label="Explication affichée après la correction" id={`qx-${i}`}><input id={`qx-${i}`} type="text" value={q.explication} onChange={(e) => maj(i, { explication: e.target.value })} /></Champ>
        </fieldset>
      ))}
      <div className="boutons">
        <button type="button" className="bouton secondaire" onClick={() => setQs([...qs, nouvelle()])}><Plus /> Question</button>
        <button className="bouton">Créer le quiz</button>
      </div>
    </form>
  )
}

const TYPES_Q = [
  ['positionnement', 'Positionnement', 'Avant la formation : besoins, niveau, aménagements (RNQ 8, 10, 26)'],
  ['quiz', 'Quiz', 'Évaluation des acquis, en direct sur les téléphones (RNQ 11)'],
  ['chaud', 'Évaluation à chaud', 'Dernier jour, en salle avec le QR code (RNQ 30)'],
  ['froid', 'Évaluation à froid', 'J+60 (deux mois après), envoyée par e-mail avec un lien et un QR code (RNQ 11, 30)'],
  ['entreprise', 'Appréciation de l’entreprise', 'J+30, au responsable du client : besoin couvert, effets observés (RNQ 30)'],
  ['financeur', 'Appréciation du financeur', 'J+45, à l’OPCO ou au financeur : dossier, délais, facturation (RNQ 30)'],
]

function OngletQuestionnaires({ f, recharger }) {
  const [agir, occupe] = useAction()
  const notifier = useNotifier()
  const [qr, setQr] = useState(null)
  const [salle, setSalle] = useState(null)
  const [analyse, setAnalyse] = useState(null)
  const [quiz, setQuiz] = useState(false)
  const creer = async (type, questions) => {
    const r = await agir(() => api.questionnaire(f.id, type, questions), 'Questionnaire créé.')
    if (r) { setQuiz(false); setQr(r); recharger() }
  }
  const lancer = async (q, mode) => {
    const s = await agir(() => api.creerSalle(q.id, mode))
    if (s) setSalle(s)
  }
  const viser = async (qid) => (await agir(() => api.porte(f.id, qid), qid ? 'Le QR de la formation ouvre maintenant ce questionnaire.' : 'Le QR de la formation revient en attente.')) && recharger()
  const nomFichier = 'qr-' + (f.intitule || 'formation').normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '').slice(0, 30)
  return (
    <>
      <section className="carte">
        <div className="carte-titre"><h2><QrCode aria-hidden /> QR permanent de la formation</h2></div>
        <div className="porte">
          <img className="qr-moyen" src={qrSvg(f.porte.lien)} alt="QR code permanent de la formation" />
          <div>
            <p><strong>Un seul QR pour toute la formation</strong>, à coller dans le PowerPoint (diapositive d’accueil, de quiz, d’évaluation). Les stagiaires le scannent : la page attend, puis s’ouvre toute seule sur ce que vous lancez.</p>
            <p aria-live="polite">Ouvre en ce moment : <strong>{f.porte.salle ? `la salle en direct ${f.porte.salle}` : f.porte.cible || 'la page d’attente'}</strong></p>
            <div className="boutons">
              <a className="bouton petit" href={qrPng(f.porte.lien, nomFichier)} download><Download size={16} /> Image pour PowerPoint (PNG)</a>
              <button className="bouton secondaire petit" onClick={() => navigator.clipboard.writeText(f.porte.lien).then(() => notifier('Lien copié.'))}><Link2 size={16} /> Lien</button>
              {f.porte.cible && <button className="bouton secondaire petit" disabled={occupe} onClick={() => viser(null)}>Remettre en attente</button>}
            </div>
            <small style={{ color: 'var(--gris)' }}>Priorité : une salle en direct ouverte, sinon le questionnaire choisi (bouton « Via le QR »), sinon l’attente. Valable 2 ans.</small>
          </div>
        </div>
      </section>
      <section className="carte">
        <div className="carte-titre"><h2><Plus aria-hidden /> Créer</h2>{f.marqueBlanche && <span className="etiquette sombre">marque blanche : sans logo YEBA</span>}</div>
        <div className="grille g4">
          {TYPES_Q.map(([t, titre, aide]) => (
            <button key={t} className="carte" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit' }} disabled={occupe} onClick={() => (t === 'quiz' ? setQuiz(true) : creer(t))}>
              <strong style={{ color: 'var(--bleu)', fontFamily: 'Montserrat' }}>{titre}</strong><br /><small style={{ color: 'var(--gris)' }}>{aide}</small>
            </button>
          ))}
        </div>
        {!f.objectifs?.length && <div className="alerte orange" style={{ marginTop: 12 }}>Aucun objectif pédagogique saisi : les évaluations ne pourront pas mesurer leur atteinte (onglet Infos ou Séquençage).</div>}
      </section>
      <section className="carte">
        <h2>Questionnaires de la formation</h2>
        {f.questionnaires.length ? f.questionnaires.map((q) => (
          <div key={q.id} className="piece" style={{ gridTemplateColumns: '1fr auto' }}>
            <div><strong>{q.titre}</strong><div style={{ color: 'var(--gris)', fontSize: '0.9rem' }}>{q.reponses} réponse(s)</div></div>
            <div className="boutons">
              <button className="bouton secondaire petit" onClick={() => setQr(q)}><QrCode size={16} /> QR</button>
              {q.type !== 'quiz' && <button className={'bouton petit ' + (f.porte.id === q.id ? '' : 'secondaire')} aria-pressed={f.porte.id === q.id} disabled={occupe} onClick={() => viser(f.porte.id === q.id ? null : q.id)}><Radio size={16} /> Via le QR</button>}
              <button className="bouton secondaire petit" onClick={() => navigator.clipboard.writeText(q.lien).then(() => notifier('Lien copié.'))}><Link2 size={16} /> Lien</button>
              {['quiz', 'chaud'].includes(q.type) && <button className="bouton or petit" onClick={() => lancer(q, q.type === 'quiz' ? 'pilote' : 'libre')}><Radio size={16} /> En direct</button>}
              {q.type === 'froid' && <button className="bouton secondaire petit" title="L’e-mail J+60 part d’Airtable (A-12) : colle ce lien dans SESSIONS › « Lien questionnaire à froid (J+60) » et dépose le QR (bouton QR) dans « QR questionnaire à froid (J+60) »." onClick={() => navigator.clipboard.writeText(q.lien).then(() => notifier('Lien copié. Dans Airtable › SESSIONS : colle-le dans « Lien questionnaire à froid (J+60) », puis dépose le QR (bouton QR › télécharger) dans « QR questionnaire à froid (J+60) ». L’e-mail partira seul à J+60.'))}><Mail size={16} /> Pour Airtable (J+60)</button>}
              {['positionnement', 'entreprise', 'financeur'].includes(q.type) && <button className="bouton secondaire petit" disabled={occupe} onClick={() => agir(() => api.envoyerQuestionnaire(q.id), (r) => `${r.prepares} e-mail(s) préparé(s) dans « À valider »${r.incomplets ? `, dont ${r.incomplets} sans adresse` : ''}.`)}><Mail size={16} /> Préparer l’envoi</button>}
              <button className="bouton secondaire petit" onClick={() => setAnalyse(q)}><BarChart3 size={16} /> Résultats</button>
            </div>
          </div>
        )) : <p className="vide">Aucun questionnaire pour l’instant.</p>}
      </section>
      {quiz && <Modale titre="Nouveau quiz" onFermer={() => setQuiz(false)}><QuizEditeur onCreer={(qs) => creer('quiz', qs)} /></Modale>}
      {qr && (
        <Modale titre={qr.titre} onFermer={() => setQr(null)}>
          <div style={{ textAlign: 'center' }}>
            <img className="qr-grand" style={{ border: '2px solid var(--trait)' }} src={qr.qr ? qrEnImage(qr.qr) : `/api/pilotage/qr?t=${encodeURIComponent(qr.lien)}`} alt="QR code du questionnaire" />
            <p style={{ wordBreak: 'break-all', fontSize: '0.85rem', color: 'var(--gris)' }}>{qr.lien}</p>
            <p>Lien signé, valable {qr.type === 'froid' ? '120' : '30'} jours. Aucun compte à créer pour les stagiaires.</p>
            {qr.lien && <a className="bouton petit" href={qrPng(qr.lien, 'qr-' + qr.type)} download><Download size={16} /> Image PNG</a>}
          </div>
        </Modale>
      )}
      {analyse && <Analyse questionnaire={analyse} onFermer={() => setAnalyse(null)} />}
      {salle && <Salle salle={salle} onFermer={() => { setSalle(null); recharger() }} />}
    </>
  )
}

/* ---------- Distanciel : journal des séances Google Meet ---------- */
function OngletDistanciel({ f, recharger }) {
  const [agir, occupe] = useAction()
  const [s, setS] = useState({ date: f.jours?.[0]?.date || '', debut: '', fin: '', participants: '', deroule: '', transcription: '', consentement: false, synthetiser: true })
  const enregistrer = async (e) => {
    e.preventDefault()
    const participants = s.participants.split('\n').filter(Boolean).map((l) => { const [nom, arrivee, depart] = l.split(';').map((x) => x.trim()); return { nom, arrivee, depart } })
    const deroule = s.deroule.split('\n').filter(Boolean).map((l) => ({ heure: l.slice(0, 5), sujet: l.slice(5).replace(/^[\s—–-]+/, '') }))
    ;(await agir(() => api.seance(f.id, { ...s, participants, deroule }), 'Séance ajoutée au journal.')) && (setS({ ...s, participants: '', deroule: '', transcription: '' }), recharger())
  }
  return (
    <>
      <section className="carte">
        <div className="carte-titre"><h2><Video aria-hidden /> Journal de séance à distance</h2><div className="boutons"><Loi>Art. D.6313-3-1 c. trav.</Loi><Loi>RGPD</Loi><Loi>IA Act : risque minimal</Loi></div></div>
        {f.lienVisio && <p>Lien de la classe : <a href={f.lienVisio} target="_blank" rel="noopener noreferrer">{f.lienVisio}</a></p>}
        <p style={{ color: 'var(--gris)' }}>Collez la liste de présence exportée de Meet (une ligne par personne : <em>Nom ; arrivée ; départ</em>) et, si vous l’avez, la transcription Meet. La synthèse (déroulé et points abordés) est faite par l’IA configurée ; noms des stagiaires, e-mails et téléphones sont retirés avant l’envoi.</p>
        <form onSubmit={enregistrer}>
          <div className="grille g3">
            <Champ label="Date" id="sd"><input id="sd" type="date" required value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></Champ>
            <Champ label="Début" id="sdb"><input id="sdb" type="time" required value={s.debut} onChange={(e) => setS({ ...s, debut: e.target.value })} /></Champ>
            <Champ label="Fin" id="sf"><input id="sf" type="time" required value={s.fin} onChange={(e) => setS({ ...s, fin: e.target.value })} /></Champ>
          </div>
          <Champ label="Participants (Nom ; arrivée ; départ)" id="sp"><textarea id="sp" value={s.participants} onChange={(e) => setS({ ...s, participants: e.target.value })} placeholder={'Kévin Goujon ; 08:58 ; 12:02'} /></Champ>
          <Champ label="Déroulé (HH:MM sujet, une ligne par étape)" id="sdr"><textarea id="sdr" value={s.deroule} onChange={(e) => setS({ ...s, deroule: e.target.value })} placeholder={'09:00 Accueil et tour de table'} /></Champ>
          <Champ label="Transcription (facultatif)" id="st"><textarea id="st" value={s.transcription} onChange={(e) => setS({ ...s, transcription: e.target.value })} /></Champ>
          {s.transcription && (
            <>
              <label className="case"><input type="checkbox" checked={s.consentement} onChange={(e) => setS({ ...s, consentement: e.target.checked })} /> Les participants ont été informés de la transcription et l’ont acceptée (obligatoire).</label>
              <label className="case"><input type="checkbox" checked={s.synthetiser} onChange={(e) => setS({ ...s, synthetiser: e.target.checked })} /> Produire une synthèse par l’IA (à relire).</label>
            </>
          )}
          <button className="bouton" style={{ marginTop: 12 }} disabled={occupe}>Ajouter au journal</button>
        </form>
      </section>
      {f.seances.map((x) => (
        <section className="carte" key={x.id}>
          <h3>{dateFr(x.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {x.debut}–{x.fin}</h3>
          <p>{x.participants.length} participant(s) : {x.participants.map((p) => `${p.nom} (${p.arrivee || '?'}–${p.depart || '?'})`).join(', ')}</p>
          {x.deroule.length > 0 && <ul>{x.deroule.map((d, i) => <li key={i}><strong>{d.heure}</strong> {d.sujet}</li>)}</ul>}
          {x.synthese && <div className="alerte"><div><strong>Synthèse IA (à relire)</strong><p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{typeof x.synthese === 'string' ? x.synthese : JSON.stringify(x.synthese, null, 1)}</p></div></div>}
        </section>
      ))}
    </>
  )
}

function OngletFacture({ f, aller, recharger }) {
  const [agir, occupe] = useAction()
  return (
    <section className="carte">
      <div className="carte-titre"><h2><Receipt aria-hidden /> Facturation</h2><Loi>CGI art. 242 nonies A · c. com. L.441-9</Loi></div>
      {f.factures.length ? (
        <table><thead><tr><th>Numéro</th><th>Statut</th><th className="nombre">HT</th><th>Échéance</th><th></th></tr></thead>
          <tbody>{f.factures.map((x) => <tr key={x.id}><td>{x.numero || 'brouillon'}</td><td>{x.statut}</td><td className="nombre">{x.ht?.toLocaleString('fr-FR')} €</td><td>{x.echeance ? dateFr(x.echeance) : '—'}</td><td><button className="bouton secondaire petit" onClick={() => aller('factures', x.id)}>Ouvrir</button></td></tr>)}</tbody></table>
      ) : <p>Aucune facture. Le brouillon est préparé automatiquement le dernier jour ; tu peux aussi le créer maintenant.</p>}
      <button className="bouton" style={{ marginTop: 12 }} disabled={occupe} onClick={async () => { const r = await agir(() => api.brouillonFacture(f.id)); if (r) aller('factures', r.id) }}><Receipt /> Préparer la facture</button>
    </section>
  )
}

/* ---------- Liaison avec la session Airtable (table SESSIONS) ---------- */
function LiaisonAirtable({ f, recharger }) {
  const [agir, occupe] = useAction()
  const [sessions, setSessions] = useState(null)
  return (
    <div style={{ marginTop: 20, padding: 16, border: '2px solid var(--trait)', borderRadius: 12 }}>
      <h3 style={{ marginTop: 0 }}><Link2 aria-hidden /> Session Airtable reliée</h3>
      <p style={{ margin: '4px 0 10px' }}>{f.airtableSession ? <>Reliée à <code>{f.airtableSession}</code> : stagiaires, présences et résultats remontent dans ton Airtable.</> : 'Non reliée : rien de cette formation ne part vers Airtable.'}</p>
      {sessions ? (
        <Champ label="Choisir la session Airtable" id="session-airtable">
          <select id="session-airtable" defaultValue={f.airtableSession || ''} disabled={occupe} onChange={async (e) => (await agir(() => api.majFormation(f.id, { airtableSession: e.target.value || null }), 'Liaison enregistrée.')) && recharger()}>
            <option value="">— aucune —</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{[s.debut && dateFr(s.debut), s.lieu, s.horaires, s.statut].filter(Boolean).join(' · ') || s.id}</option>)}
          </select>
        </Champ>
      ) : <button className="bouton secondaire" disabled={occupe} onClick={async () => { const r = await agir(() => api.airtableSessions()); if (r) setSessions(r) }}><Link2 /> Lister les sessions Airtable (1 appel)</button>}
    </div>
  )
}

const ONGLETS = [
  ['qualiopi', 'Qualiopi'], ['parcours', 'À faire faire'], ['stagiaires', 'Stagiaires'], ['documents', 'Documents'], ['emargement', 'Émargement'], ['questionnaires', 'Questionnaires'], ['distanciel', 'Distanciel'], ['facture', 'Facture'], ['infos', 'Infos'],
]

export function Detail({ id, onglet: ongletInitial, aller, referentiels, test = false }) {
  const f = useCharger(() => api.formation(id), [id])
  const [onglet, setOnglet] = useState(ongletInitial || (test ? 'emargement' : 'qualiopi'))
  const [agir, occupe] = useAction()
  if (f.charge && !f.donnees) return <Chargement />
  if (f.erreur) return <Erreur texte={f.erreur} />
  const x = f.donnees
  const onglets = ONGLETS.filter(([k]) => (k !== 'distanciel' || x.modalite !== 'presentiel') && !(test && ['facture', 'infos', 'qualiopi'].includes(k)))
  return (
    <>
      {!test && <button className="bouton discret" onClick={() => aller('formations')}><ArrowLeft /> Toutes les formations</button>}
      <div className="entete">
        <div>
          <h1>{x.intitule}</h1>
          <div className="filet-or" />
          <p>
            {referentiels.types?.[x.type]?.libelle} · {referentiels.modalites?.[x.modalite]} · {x.debut ? `${dateFr(x.debut)} → ${dateFr(x.fin)}` : 'dates à saisir'}{x.lieu ? ` · ${x.lieu}` : ''}
          </p>
        </div>
        <div className="boutons">
          {x.marqueBlanche && <span className="etiquette sombre"><ShieldAlert size={14} /> marque blanche</span>}
          <span className={'etiquette ' + (x.controle.score === 100 ? 'vert' : 'orange')}>Qualiopi {x.controle.score} %</span>
        </div>
      </div>
      <div className="onglets" role="tablist">
        {onglets.map(([k, t]) => <button key={k} role="tab" id={'tab-' + k} aria-selected={onglet === k} aria-controls="panneau-formation" tabIndex={onglet === k ? 0 : -1} onClick={() => setOnglet(k)} onKeyDown={(e) => { const i = onglets.findIndex(([c]) => c === k); const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (n === null) return; const c = onglets[(n + onglets.length) % onglets.length][0]; setOnglet(c); document.getElementById('tab-' + c)?.focus() }}>{t}</button>)}
      </div>
      <div id="panneau-formation" role="tabpanel" aria-labelledby={'tab-' + onglet}>
      {onglet === 'qualiopi' && <OngletQualiopi f={x} recharger={f.recharger} />}
      {onglet === 'parcours' && <OngletParcours f={x} />}
      {onglet === 'stagiaires' && <OngletStagiaires f={x} recharger={f.recharger} />}
      {onglet === 'documents' && <OngletDocuments f={x} recharger={f.recharger} allerOnglet={setOnglet} aller={aller} />}
      {onglet === 'emargement' && <OngletEmargement f={x} recharger={f.recharger} />}
      {onglet === 'questionnaires' && <OngletQuestionnaires f={x} recharger={f.recharger} />}
      {onglet === 'distanciel' && <OngletDistanciel f={x} recharger={f.recharger} />}
      {onglet === 'facture' && <OngletFacture f={x} aller={aller} recharger={f.recharger} />}
      {onglet === 'infos' && (
        <section className="carte">
          <FormationFiche initiale={x} referentiels={referentiels} occupe={occupe} onEnregistrer={async (m) => (await agir(() => api.majFormation(x.id, m), 'Formation enregistrée.')) && f.recharger()} />
          {!x.marqueBlanche && <LiaisonAirtable f={x} recharger={f.recharger} />}
          <hr style={{ margin: '24px 0', border: 0, borderTop: '1px solid var(--trait)' }} />
          <button className="bouton danger" disabled={occupe} onClick={async () => confirm('Annuler cette formation ? Elle disparaîtra du tableau de bord (les preuves sont conservées).') && (await agir(() => api.majFormation(x.id, { statut: 'annulee' }), 'Formation annulée.')) && aller('formations')}><Trash2 /> Annuler la formation</button>
        </section>
      )}
      </div>
    </>
  )
}

export default function Formations({ cible, aller, referentiels }) {
  const [agir, occupe] = useAction()
  const [filtre, setFiltre] = useState('')
  const liste = useCharger(() => (cible ? Promise.resolve(null) : api.formations()), [cible])
  if (cible === 'nouvelle')
    return (
      <>
        <button className="bouton discret" onClick={() => aller('formations')}><ArrowLeft /> Retour</button>
        <h1>Nouvelle formation</h1>
        <div className="filet-or" />
        <section className="carte">
          <FormationFiche referentiels={referentiels} occupe={occupe} onEnregistrer={async (m) => { const r = await agir(() => api.creerFormation(m), 'Formation créée : la checklist Qualiopi est prête.'); if (r) aller('formations', r.id) }} />
        </section>
      </>
    )
  if (cible) {
    const [id, onglet] = cible.split(':')
    return <Detail id={id} onglet={onglet} aller={aller} referentiels={referentiels} />
  }
  if (liste.charge && !liste.donnees) return <Chargement />
  const toutes = (liste.donnees || []).filter((f) => f.statut !== 'annulee' && (!filtre || (f.intitule + ' ' + (f.client?.nom || '')).toLowerCase().includes(filtre.toLowerCase()))).sort((a, b) => String(b.debut || '').localeCompare(String(a.debut || '')))
  return (
    <>
      <div className="entete">
        <div><h1>Formations</h1><div className="filet-or" /><p>Chaque session a sa checklist Qualiopi, ses stagiaires, ses preuves et sa facture.</p></div>
        <button className="bouton" onClick={() => aller('formations', 'nouvelle')}><Plus /> Nouvelle formation</button>
      </div>
      <Erreur texte={liste.erreur} />
      <input type="search" aria-label="Rechercher une formation" placeholder="Rechercher (intitulé, client)…" value={filtre} onChange={(e) => setFiltre(e.target.value)} style={{ marginBottom: 16, maxWidth: 420 }} />
      <section className="carte defilement" tabIndex={0} aria-label="Tableau (faire défiler horizontalement si besoin)">
        {toutes.length ? (
          <table>
            <thead><tr><th>Formation</th><th>Type</th><th>Dates</th><th className="nombre">Stagiaires</th><th>Qualiopi</th></tr></thead>
            <tbody>{toutes.map((f) => (
              <tr key={f.id} onClick={() => aller('formations', f.id)} style={{ cursor: 'pointer' }}>
                <td><strong>{f.intitule}</strong><br /><small style={{ color: 'var(--gris)' }}>{f.client?.nom || f.centre?.nom}{f.marqueBlanche ? ' · marque blanche' : ''}</small></td>
                <td>{referentiels.types?.[f.type]?.libelle}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{f.debut ? dateFr(f.debut, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
                <td className="nombre">{(f.apprenants || []).length}</td>
                <td style={{ minWidth: 140 }}><div className={'progression' + (f.controle.score === 100 ? ' or' : '')}><div style={{ width: `${f.controle.score}%` }} /></div>{f.controle.bloquants.length > 0 && <span className="etiquette rouge" style={{ marginTop: 4 }}>{f.controle.bloquants.length} bloquant(s)</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="vide">Aucune formation. Crée-en une, ou synchronise Airtable depuis le tableau de bord.</p>}
      </section>
    </>
  )
}
