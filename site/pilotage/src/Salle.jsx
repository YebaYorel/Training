import { useEffect, useState } from 'react'
import { Play, CheckCircle2, ChevronRight, Square, Maximize2, Users, X, Timer, Download, Printer, Trophy, Flame } from 'lucide-react'
import { api, qrEnImage } from './api.js'
import { useAction } from './ui.jsx'
import { Avatar, BoutonSon, Chrono, CompteARebours, MODES_JEU, Podium, mmss, useHorloge } from './jeu/Jeu.jsx'

/**
 * Écran projeté par le formateur : QR code + salle d'attente → lancement (intro du logo sur les téléphones)
 * → question / répartition des réponses → correction → question suivante → fin (résultats enregistrés).
 */
export default function Salle({ salle, onFermer }) {
  if (salle.jeu) return <SalleJeu salle={salle} onFermer={onFermer} />
  return <SalleEvaluation salle={salle} onFermer={onFermer} />
}

function SalleEvaluation({ salle, onFermer }) {
  const [etat, setEtat] = useState({ ...salle, participants: [] })
  const [agir, occupe] = useAction()
  useEffect(() => {
    const es = new EventSource(`/api/pilotage/salles/${salle.code}/flux`)
    es.addEventListener('salle', (e) => setEtat((x) => ({ ...x, ...JSON.parse(e.data) })))
    return () => es.close()
  }, [salle.code])
  const commande = (action) => agir(() => api.commande(salle.code, action))
  const plein = () => document.getElementById('salle-projetee')?.requestFullscreen?.()
  const q = etat.question
  const d = etat.detail
  const libre = etat.mode === 'libre'
  const termines = etat.participants.filter((p) => p.termine).length

  return (
    <div className="modale-fond" style={{ placeItems: 'stretch' }}>
      <div id="salle-projetee" className="salle-projetee" role="dialog" aria-modal="true" aria-label={'Salle ' + salle.code} style={{ overflow: 'auto' }}>
        <div className="boutons" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
          <span className="etiquette sombre">{etat.titre}</span>
          <div className="boutons">
            <button className="bouton secondaire petit" onClick={plein}><Maximize2 size={16} /> Plein écran</button>
            <button className="bouton secondaire petit" onClick={onFermer} aria-label="Fermer la salle"><X size={16} /></button>
          </div>
        </div>

        {etat.etat === 'attente' && (
          <div className="grille g2" style={{ alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <img className="qr-grand" src={qrEnImage(salle.qr)} alt={`QR code pour rejoindre la salle ${salle.code}`} />
              <p style={{ marginTop: 12, fontSize: '1.2rem' }}>ou sur {new URL(salle.lien).host}/p/ avec le code</p>
              <div className="code">{salle.code}</div>
            </div>
            <div>
              <h2><Users style={{ verticalAlign: '-4px', color: 'var(--or)' }} /> {etat.participants.length} connecté{etat.participants.length > 1 ? 's' : ''}</h2>
              <div className="participants-bulles" aria-live="polite">{etat.participants.map((p, i) => <span key={i}>{p.pseudo}</span>)}</div>
              <p style={{ marginTop: 18, color: '#dfe6f2' }}>Quand tout le monde est là, lancez : le logo se grave sur chaque téléphone, s’illumine, puis {libre ? 'le questionnaire s’ouvre' : 'la première question apparaît'}.</p>
              <button className="bouton or" style={{ fontSize: '1.2rem', minHeight: 58 }} disabled={occupe || !etat.participants.length} onClick={() => commande('lancer')}><Play /> Lancer</button>
            </div>
          </div>
        )}

        {etat.etat === 'intro' && <h2 style={{ textAlign: 'center', marginTop: 80 }}>Gravure du logo en cours sur les téléphones…</h2>}

        {libre && etat.etat === 'question' && (
          <div style={{ textAlign: 'center', marginTop: 40 }}>
            <h2>Questionnaire ouvert</h2>
            <div className="code" aria-live="polite">{termines} / {etat.participants.length}</div>
            <p>ont terminé</p>
            <button className="bouton or" disabled={occupe} onClick={() => confirm('Clore le questionnaire et enregistrer les réponses ?') && commande('terminer')}><Square /> Clore et enregistrer</button>
          </div>
        )}

        {!libre && q && (
          <div>
            <p style={{ color: 'var(--or)', fontWeight: 700, fontSize: '1.1rem' }}>Question {q.numero} / {etat.total}</p>
            <h2 style={{ fontSize: '2.2rem' }}>{q.libelle}</h2>
            {(q.options || []).map((o, i) => {
              const n = d?.options?.[i] || 0
              const pct = d?.repondants ? Math.round((n / d.repondants) * 100) : 0
              const montrer = etat.etat === 'correction'
              return (
                <div key={i} className={'barre-reponse' + (montrer && i === q.bonne ? ' bonne' : '')}>
                  <div className="fond"><div style={{ width: montrer ? `${pct}%` : '0%' }} /><span>{String.fromCharCode(65 + i)}. {o} {montrer && i === q.bonne ? '✓' : ''}</span></div>
                  <strong className="nombre">{montrer ? `${pct} %` : ''}</strong>
                </div>
              )
            })}
            <p aria-live="polite" style={{ fontSize: '1.2rem', marginTop: 14 }}>{d?.repondants || 0} réponse(s) sur {etat.participants.length}</p>
            {etat.etat === 'correction' && q.explication && <div className="alerte" style={{ color: 'var(--noir)' }}><CheckCircle2 color="var(--vert)" /> {q.explication}</div>}
            <div className="boutons" style={{ marginTop: 10 }}>
              {etat.etat === 'question' && <button className="bouton or" disabled={occupe} onClick={() => commande('corriger')}><CheckCircle2 /> Afficher la correction</button>}
              {etat.etat === 'correction' && <button className="bouton or" disabled={occupe} onClick={() => commande('suivante')}><ChevronRight /> {q.numero >= etat.total ? 'Terminer' : 'Question suivante'}</button>}
              <button className="bouton secondaire" disabled={occupe} onClick={() => confirm('Arrêter le quiz maintenant et enregistrer les réponses ?') && commande('terminer')}><Square /> Arrêter</button>
            </div>
          </div>
        )}

        {etat.etat === 'fin' && (
          <div style={{ textAlign: 'center', marginTop: 50 }}>
            <h2>Merci à tous !</h2>
            <p>Réponses enregistrées pour {etat.participants.filter((p) => p.repondu).length} participant(s). L’analyse est disponible dans l’onglet Questionnaires.</p>
            <button className="bouton or" onClick={onFermer}>Fermer</button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ================= Jeu-quiz projeté ================= */
const PLURIEL = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

function SalleJeu({ salle, onFermer }) {
  const [etat, setEtat] = useState({ ...salle })
  const [partie, setPartie] = useState(null)
  const [podiumFini, setPodiumFini] = useState(false)
  const [agir, occupe] = useAction()
  useEffect(() => {
    const es = new EventSource(`/api/pilotage/salles/${salle.code}/flux`)
    es.addEventListener('salle', (e) => setEtat((x) => ({ ...x, ...JSON.parse(e.data) })))
    return () => es.close()
  }, [salle.code])
  const t = useHorloge(etat.maintenant, 500)
  const commande = async (action, valeur) => {
    const r = await agir(() => api.commande(salle.code, action, valeur))
    if (r) setEtat((x) => ({ ...x, ...r }))
    if (r?.partie) setPartie(r.partie)
    return r
  }
  const plein = () => document.getElementById('salle-projetee')?.requestFullscreen?.()
  const joueurs = etat.participants || []
  const prets = joueurs.filter((p) => p.avatar !== null).length
  const connectes = joueurs.filter((p) => p.connecte).length
  const q = etat.question
  const d = etat.detail
  const mode = MODES_JEU.find((m) => m[0] === etat.modeJeu) || MODES_JEU[0]

  return (
    <div className="modale-fond" style={{ placeItems: 'stretch' }}>
      <div id="salle-projetee" className="salle-projetee jeu" role="dialog" aria-modal="true" aria-label={'Jeu ' + salle.code} style={{ overflow: 'auto' }}>
        <div className="boutons ne-pas-imprimer" style={{ justifyContent: 'space-between', marginBottom: 18 }}>
          <div className="boutons">
            <span className="etiquette sombre">{etat.titre}</span>
            <span className={'badge-jeu' + (etat.modeJeu === 'mortsubite' ? ' rouge' : '')}>Mode {mode[1]}</span>
          </div>
          <div className="boutons">
            <BoutonSon />
            <button className="bouton secondaire petit" onClick={plein}><Maximize2 size={16} /> Plein écran</button>
            <button className="bouton secondaire petit" onClick={() => (etat.etat === 'attente' || etat.etat === 'fin' || confirm('Quitter la partie en cours ?')) && onFermer()} aria-label="Fermer la salle"><X size={16} /></button>
          </div>
        </div>

        {etat.etat === 'attente' && (
          <>
            <div className="grille g2" style={{ alignItems: 'start' }}>
              <div style={{ textAlign: 'center' }}>
                <img className="qr-grand" src={qrEnImage(salle.qr)} alt={`QR code pour rejoindre la partie ${salle.code}`} />
                <p style={{ marginTop: 12, fontSize: '1.2rem' }}>ou sur {new URL(salle.lien).host}/p/ avec le code</p>
                <div className="code">{salle.code}</div>
              </div>
              <div>
                <h2><Users style={{ verticalAlign: '-4px', color: 'var(--or)' }} /> {PLURIEL(joueurs.length, 'joueur')} · {PLURIEL(prets, 'prêt')}</h2>
                <p style={{ color: '#dfe6f2', margin: '4px 0 12px' }}>{connectes} connecté{connectes > 1 ? 's' : ''} en ce moment{joueurs.length > connectes ? ` · ${joueurs.length - connectes} déconnecté(s)` : ''}</p>
                <label className="boutons" style={{ gap: 10, marginBottom: 14, cursor: 'pointer' }}>
                  <input type="checkbox" checked={etat.chronoAvatar} disabled={occupe} onChange={(e) => commande('chrono', e.target.checked)} style={{ width: 24, height: 24 }} />
                  <span><Timer size={18} style={{ verticalAlign: '-3px', color: 'var(--or)' }} /> Chrono avatar 1 min 30 (sinon avatar attribué d’office)</span>
                </label>
                <div className="joueurs" aria-live="polite">
                  {joueurs.map((p) => (
                    <div key={p.pseudo} className={'joueur' + (p.connecte ? '' : ' hors')}>
                      <Avatar n={p.avatar} taille={44} />
                      <div><strong>{p.pseudo}</strong><small>{p.avatar !== null ? 'Prêt' : p.limiteAvatar ? `Choisit son avatar · ${mmss(p.limiteAvatar - t)}` : 'Choisit son avatar'}</small></div>
                      <span className="pastille-co" title={p.connecte ? 'Connecté' : 'Déconnecté'} aria-label={p.connecte ? 'Connecté' : 'Déconnecté'} />
                    </div>
                  ))}
                  {!joueurs.length && <p style={{ color: '#c3cbd8' }}>En attente des premiers joueurs…</p>}
                </div>
              </div>
            </div>
            <h2 style={{ marginTop: 26 }}>Mode de jeu</h2>
            <div className="plaquettes" role="radiogroup" aria-label="Mode de jeu">
              {MODES_JEU.map(([cle, nom, regle]) => (
                <button key={cle} type="button" role="radio" aria-checked={etat.modeJeu === cle} className={'plaquette ' + cle} disabled={occupe} onClick={() => commande('mode', cle)}>
                  <strong>{nom}</strong><span>{regle}</span>
                </button>
              ))}
            </div>
            <div className="boutons lancer-partie" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
              {prets < joueurs.length && <span style={{ color: '#dfe6f2' }}>{joueurs.length - prets} joueur(s) sans avatar : un avatar leur sera attribué au lancement.</span>}
              <button className="bouton or" style={{ fontSize: '1.3rem', minHeight: 62, padding: '0 30px' }} disabled={occupe || !joueurs.length} onClick={() => commande('lancer')}><Play /> Lancer la partie</button>
            </div>
          </>
        )}

        {etat.etat === 'compte' && <CompteARebours compteA={etat.compteA} maintenant={etat.maintenant} sons />}

        {q && (etat.etat === 'question' || etat.etat === 'correction') && (
          <div>
            <div className="boutons" style={{ justifyContent: 'space-between' }}>
              <p style={{ color: 'var(--or)', fontWeight: 800, fontSize: '1.2rem', margin: 0 }}>Question {q.numero} / {etat.total}</p>
              <p aria-live="polite" style={{ fontSize: '1.2rem', margin: 0 }}>{d?.repondants || 0} / {joueurs.length} ont répondu</p>
            </div>
            <h2 style={{ fontSize: 'clamp(1.8rem, 3.2vw, 2.8rem)', lineHeight: 1.2, margin: '12px 0 18px' }}>{q.libelle}</h2>
            {etat.etat === 'question' && <div style={{ marginBottom: 18 }}><Chrono ouverteA={etat.ouverteA} duree={q.duree} maintenant={etat.maintenant} grand /></div>}
            <div className={etat.etat === 'correction' ? 'grille g2' : ''} style={{ gridTemplateColumns: etat.etat === 'correction' ? 'minmax(0,1.6fr) minmax(0,1fr)' : undefined, gap: 22, alignItems: 'start' }}>
              <div>
                <div className="tuiles">
                  {(q.options || []).map((o, i) => {
                    const corr = etat.etat === 'correction'
                    const pct = d?.repondants ? Math.round(((d.options[i] || 0) / d.repondants) * 100) : 0
                    return (
                      <div key={i} className={`tuile t${i % 4}` + (corr ? (i === q.bonne ? ' bonne' : ' estompee') : '')}>
                        {corr && <span className="remplissage" style={{ width: pct + '%' }} />}
                        <span className="lettre">{String.fromCharCode(65 + i)}</span>
                        <span>{o}</span>
                        {corr && <span className="pct">{pct} %</span>}
                      </div>
                    )
                  })}
                </div>
                {etat.etat === 'correction' && q.explication && <div className="alerte" style={{ color: 'var(--noir)', marginTop: 16, fontSize: '1.1rem' }}><CheckCircle2 color="var(--vert)" /> {q.explication}</div>}
              </div>
              {etat.etat === 'correction' && (
                <div>
                  <h3 style={{ color: '#fff', margin: '0 0 10px' }}><Trophy size={20} style={{ verticalAlign: '-3px', color: 'var(--or)' }} /> Classement</h3>
                  <ol className="classement">
                    {(etat.classement || []).slice(0, 5).map((c) => (
                      <li key={c.pseudo}><span className="rang">{c.rang}</span><Avatar n={c.avatar} taille={38} /><strong>{c.pseudo}</strong>{c.serieMax > 2 && <Flame size={16} color="#f2d98a" aria-label="série" />}<span className="pts">{c.score.toLocaleString('fr-FR')}</span></li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
            <div className="boutons ne-pas-imprimer" style={{ marginTop: 18 }}>
              {etat.etat === 'question' && <button className="bouton or" disabled={occupe} onClick={() => commande('corriger')}><CheckCircle2 /> Corriger maintenant</button>}
              {etat.etat === 'correction' && <button className="bouton or" style={{ fontSize: '1.15rem' }} disabled={occupe} onClick={() => commande('suivante')}><ChevronRight /> {q.numero >= etat.total ? 'Voir le podium' : 'Question suivante'}</button>}
              <button className="bouton secondaire" disabled={occupe} onClick={() => confirm('Arrêter la partie maintenant et afficher le podium ?') && commande('terminer')}><Square /> Arrêter</button>
            </div>
          </div>
        )}

        {etat.etat === 'fin' && (
          <div>
            <h2 style={{ textAlign: 'center', fontSize: 'clamp(2rem, 4vw, 3rem)' }} className="ne-pas-imprimer">Le podium</h2>
            {(etat.classement || []).length > 0 && <div className="ne-pas-imprimer"><Podium classement={etat.classement} onTermine={() => setPodiumFini(true)} /></div>}
            {(podiumFini || !(etat.classement || []).length) && (
              <section style={{ maxWidth: 760, margin: '24px auto 0' }}>
                <h2>Classement final · {etat.titre}</h2>
                <p style={{ color: '#dfe6f2' }}>Mode {mode[1]} · {new Date().toLocaleDateString('fr-FR')} · {PLURIEL(joueurs.length, 'joueur')}</p>
                <ol className="classement">
                  {(etat.classement || []).map((c) => (
                    <li key={c.pseudo}><span className="rang">{c.rang}</span><Avatar n={c.avatar} taille={36} /><strong>{c.pseudo}</strong><small style={{ color: '#c3cbd8' }}>{c.bonnes} bonne(s) · série {c.serieMax}</small><span className="pts">{c.score.toLocaleString('fr-FR')} pts</span></li>
                  ))}
                </ol>
                <div className="boutons ne-pas-imprimer" style={{ marginTop: 18 }}>
                  {partie && <a className="bouton or" href={`/api/pilotage/parties/${partie}.csv`} download><Download size={18} /> Exporter le classement</a>}
                  <button className="bouton secondaire" onClick={() => window.print()}><Printer size={18} /> Imprimer</button>
                  <button className="bouton secondaire" onClick={onFermer}>Fermer</button>
                </div>
                <p style={{ color: '#c3cbd8', fontSize: '0.95rem' }}>Le classement et les réponses sont enregistrés dans YEBA Center (onglet Questionnaires de la formation).</p>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
