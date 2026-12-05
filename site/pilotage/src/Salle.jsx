import { useEffect, useState } from 'react'
import { Play, CheckCircle2, ChevronRight, Square, Maximize2, Users, X } from 'lucide-react'
import { api, qrEnImage } from './api.js'
import { useAction } from './ui.jsx'

/**
 * Écran projeté par le formateur : QR code + salle d'attente → lancement (intro du logo sur les téléphones)
 * → question / répartition des réponses → correction → question suivante → fin (résultats enregistrés).
 */
export default function Salle({ salle, onFermer }) {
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
