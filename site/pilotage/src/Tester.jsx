// Espace Test : Aurélien essaie lui-même, comme un stagiaire, l'émargement, les évaluations et le quiz,
// sur une session fictive qui ne compte nulle part (ni statistiques, ni BPF, ni Qualiopi, ni avis).
import { useState } from 'react'
import { FlaskConical, QrCode, RotateCcw, Play, MapPin, CheckCircle2, Smartphone } from 'lucide-react'
import { api, qrEnImage } from './api.js'
import { Chargement, Erreur, Modale, Champ, useAction, useCharger, Loi } from './ui.jsx'
import { Detail } from './Formations.jsx'

const ETAPES = [
  ['Infos', 'Saisis les horaires de chaque journée et les objectifs (5 à 8). Sans horaires, l’émargement en ligne est refusé : c’est voulu, je ne les devine jamais.'],
  ['Questionnaires', 'Crée le positionnement, le quiz, l’évaluation à chaud et à froid. Le QR permanent de la formation se colle une fois dans le PowerPoint ; « En direct » lance le jeu-quiz.'],
  ['À faire faire', 'Lien et QR de l’espace stagiaire : chacun y émarge, signe et lit ses documents. Feuilles d’émargement imprimables (secours papier).'],
  ['Émargement', 'Tu vois en direct qui a signé en ligne, demi-journée par demi-journée, et tu peux photographier la feuille papier.'],
  ['Stagiaires', 'Droit à l’image de chacun : un refus s’affiche en rouge sur l’émargement.'],
  ['Après la session', 'L’évaluation à froid part toute seule à J+60 par Airtable (A-12), avec le lien et le QR code.'],
]

export default function Tester({ aller, referentiels }) {
  const t = useCharger(() => api.test(), [])
  const [agir, occupe] = useAction()
  const [h, setH] = useState({ debut: '', fin: '', pauses: '', quizDe: '' })
  const [espace, setEspace] = useState(null)
  const [cle, setCle] = useState(0)
  if (t.charge && !t.donnees) return <Chargement />
  if (t.erreur) return <Erreur texte={t.erreur} />
  const e = t.donnees
  const recharger = () => { t.recharger(); setCle((x) => x + 1) }
  return (
    <>
      <div className="entete">
        <div><h1>Tester</h1><div className="filet-or" /><p>Essaie toi-même, avec ton téléphone, ce que vivent tes stagiaires : émargement, positionnement, quiz en direct, évaluations à chaud et à froid. La session de test ne compte nulle part et n’envoie aucun e-mail.</p></div>
        <Loi>Données fictives · exclues des statistiques</Loi>
      </div>

      <section className="carte">
        <div className="carte-titre"><h2><MapPin aria-hidden /> Pour un vrai cours, tout se met en place ici</h2></div>
        <p>Menu <strong>Formations</strong> → ta session → les onglets :</p>
        <ol className="etapes-test">
          {ETAPES.map(([o, txt]) => <li key={o}><strong>{o}</strong> — {txt}</li>)}
        </ol>
        <button className="bouton secondaire" onClick={() => aller('formations')}>Aller à mes formations</button>
      </section>

      {!e.active ? (
        <section className="carte">
          <div className="carte-titre"><h2><FlaskConical aria-hidden /> Créer la session de test du jour</h2></div>
          <form className="grille g4" onSubmit={async (ev) => { ev.preventDefault(); (await agir(() => api.creerTest({ ...h, quizDe: h.quizDe || null }), 'Session de test créée : scanne le QR de l’espace stagiaire avec ton téléphone.')) && recharger() }}>
            <Champ label="Début *" id="t-debut" aide="ex. 08:00"><input id="t-debut" type="time" required value={h.debut} onChange={(x) => setH({ ...h, debut: x.target.value })} /></Champ>
            <Champ label="Fin *" id="t-fin" aide="ex. 16:00"><input id="t-fin" type="time" required value={h.fin} onChange={(x) => setH({ ...h, fin: x.target.value })} /></Champ>
            <Champ label="Pauses" id="t-pauses" aide="ex. 10:00-10:15,12:00-13:00,14:30-14:45"><input id="t-pauses" type="text" value={h.pauses} onChange={(x) => setH({ ...h, pauses: x.target.value })} /></Champ>
            <Champ label="Quiz à essayer" id="t-quiz" aide="Copie d’un vrai quiz (l’original n’est pas touché)">
              <select id="t-quiz" value={h.quizDe} onChange={(x) => setH({ ...h, quizDe: x.target.value })}>
                <option value="">Quiz d’exemple (3 questions)</option>
                {(e.quiz || []).map((q) => <option key={q.id} value={q.id}>{q.titre} ({q.questions} q.)</option>)}
              </select>
            </Champ>
            <div><button className="bouton" disabled={occupe}><Play /> Créer la session de test</button></div>
          </form>
          <p className="aide-texte">L’émargement de test reste ouvert toute la journée, pour essayer à n’importe quelle heure (dans un vrai cours, il ouvre 30 minutes avant chaque demi-journée).</p>
        </section>
      ) : (
        <>
          <section className="carte">
            <div className="carte-titre"><h2><Smartphone aria-hidden /> Joue le stagiaire</h2><span className="etiquette vert"><CheckCircle2 size={14} /> session de test active</span></div>
            <ol className="etapes-test">
              <li>Ouvre <strong>l’espace stagiaire</strong> sur ton téléphone (QR ci-dessous) : émarge, puis réponds au positionnement.</li>
              <li>Onglet <strong>Questionnaires</strong> plus bas : « En direct » sur le quiz pour lancer le jeu, puis scanne le QR projeté.</li>
              <li>Ouvre l’<strong>évaluation à chaud</strong> et <strong>à froid</strong> (bouton QR ou Lien), réponds, puis regarde « Résultats ».</li>
              <li>Onglet <strong>Émargement</strong> : vérifie que ta signature apparaît.</li>
            </ol>
            <p>Émargements : <strong>{e.emargements.length}</strong> · Réponses : {e.questionnaires.map((q) => `${q.type} ${q.reponses}`).join(' · ')}</p>
            <div className="boutons">
              <button className="bouton or" disabled={occupe} onClick={async () => { const r = await agir(() => api.espaceTest()); if (r) setEspace(r) }}><QrCode /> Espace stagiaire de test</button>
              <button className="bouton danger" disabled={occupe} onClick={async () => confirm('Tout remettre à zéro ? Les réponses et émargements de test seront effacés (tes vraies données ne sont pas touchées).') && (await agir(() => api.viderTest(), 'Espace Test remis à zéro.')) && recharger()}><RotateCcw /> Tout remettre à zéro</button>
            </div>
          </section>
          <div className="zone-test"><Detail key={cle} id={e.id} test aller={aller} referentiels={referentiels} /></div>
        </>
      )}

      {espace && (
        <Modale titre="Espace stagiaire de test" onFermer={() => { setEspace(null); recharger() }}>
          <div style={{ textAlign: 'center' }}>
            <img className="qr-grand" style={{ border: '2px solid var(--trait)' }} src={qrEnImage(espace.qr)} alt="QR code de l’espace stagiaire de test" />
            <p><a href={espace.lien} target="_blank" rel="noopener noreferrer">Ouvrir sur cet appareil</a></p>
            <p className="aide-texte">Scanne avec ton téléphone. Tu y verras ce que voit un stagiaire : émargement, documents, questionnaires.</p>
          </div>
        </Modale>
      )}
    </>
  )
}
