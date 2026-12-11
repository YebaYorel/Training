import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, XCircle, ChevronLeft, ChevronRight, Loader2, Send, Users } from 'lucide-react'
import Chalumeau from './Chalumeau.jsx'
import { BarrePublique, Espace, Sessions, Signature } from './Espaces.jsx'
import './apprenant.css'

// Application des stagiaires (téléphone) : aucune inscription, aucun cookie, aucun traceur.
// Lien signé (?q=) pour un questionnaire, ou code de salle (?salle=) pour le direct.

async function appel(chemin, corps) {
  const r = await fetch(chemin, { method: corps ? 'POST' : 'GET', headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined, credentials: 'omit' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erreur || 'Connexion impossible, réessayez.')
  return j
}

/* ---------- Une question ---------- */
function Question({ q, valeur, onChange }) {
  const id = 'q-' + q.id
  if (q.type === 'texte')
    return <textarea id={id} aria-labelledby={id + '-l'} rows={4} maxLength={2000} value={valeur ?? ''} onChange={(e) => onChange(e.target.value)} />
  if (q.type === 'oui_non')
    return (
      <div className="choix" role="radiogroup" aria-labelledby={id + '-l'}>
        {[[true, 'Oui'], [false, 'Non']].map(([v, l]) => <button key={l} type="button" role="radio" aria-checked={valeur === v} className={valeur === v ? 'choisi' : ''} onClick={() => onChange(v)}>{l}</button>)}
      </div>
    )
  if (q.type === 'nps')
    return (
      <div className="nps" role="radiogroup" aria-labelledby={id + '-l'}>
        {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" role="radio" aria-checked={valeur === n} className={valeur === n ? 'choisi' : ''} onClick={() => onChange(n)}>{n}</button>)}
      </div>
    )
  if (q.type === 'multi') {
    const v = Array.isArray(valeur) ? valeur : []
    return (
      <div className="choix" role="group" aria-labelledby={id + '-l'}>
        {q.options.map((o, i) => <button key={i} type="button" role="checkbox" aria-checked={v.includes(i)} className={v.includes(i) ? 'choisi' : ''} onClick={() => onChange(v.includes(i) ? v.filter((x) => x !== i) : [...v, i])}>{o}</button>)}
      </div>
    )
  }
  return (
    <div className="choix" role="radiogroup" aria-labelledby={id + '-l'}>
      {q.options.map((o, i) => <button key={i} type="button" role="radio" aria-checked={valeur === i} className={valeur === i ? 'choisi' : ''} onClick={() => onChange(i)}>{o}</button>)}
    </div>
  )
}

/* ---------- Questionnaire complet, une question par écran ---------- */
function Formulaire({ titre, questions, demanderNom = true, onEnvoyer }) {
  const [i, setI] = useState(demanderNom ? -1 : 0)
  const [nom, setNom] = useState('')
  const [rep, setRep] = useState({})
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const q = questions[i]
  const repondue = (x) => x.facultatif || x.type === 'texte' || (rep[x.id] !== undefined && !(Array.isArray(rep[x.id]) && !rep[x.id].length))
  const envoyer = async () => {
    setEnvoi(true)
    setErreur('')
    try {
      await onEnvoyer(rep, nom.trim())
    } catch (e) {
      setErreur(e.message)
      setEnvoi(false)
    }
  }
  if (i === -1)
    return (
      <form className="ecran" onSubmit={(e) => { e.preventDefault(); setI(0) }}>
        <h1>{titre}</h1>
        <label htmlFor="nom">Votre prénom et votre nom</label>
        <input id="nom" type="text" autoComplete="name" required minLength={2} maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} />
        <p className="aide">Il sert uniquement au suivi de votre formation. Sur le site, un avis n’est publié qu’avec votre accord, signé de votre prénom et de l’initiale de votre nom.</p>
        <button className="principal plein">Commencer <ChevronRight /></button>
      </form>
    )
  return (
    <div className="ecran">
      <div className="barre" role="progressbar" aria-valuemin={1} aria-valuemax={questions.length} aria-valuenow={i + 1} aria-label={`Question ${i + 1} sur ${questions.length}`}><div style={{ width: `${((i + 1) / questions.length) * 100}%` }} /></div>
      <p className="compteur">{i + 1} / {questions.length}</p>
      <h2 id={'q-' + q.id + '-l'}>{q.libelle}{q.facultatif && <span className="facultatif"> (facultatif)</span>}</h2>
      <Question q={q} valeur={rep[q.id]} onChange={(v) => setRep({ ...rep, [q.id]: v })} />
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <div className="navigation">
        <button type="button" className="secondaire" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Question précédente"><ChevronLeft /></button>
        {i < questions.length - 1 ? (
          <button type="button" className="principal" disabled={!repondue(q)} onClick={() => setI(i + 1)}>Suivant <ChevronRight /></button>
        ) : (
          <button type="button" className="principal" disabled={envoi || !questions.every(repondue)} onClick={envoyer}>{envoi ? <Loader2 className="tourne" /> : <Send />} Envoyer</button>
        )}
      </div>
    </div>
  )
}

function Merci({ texte = 'Merci ! Vos réponses sont enregistrées.', onSuite }) {
  // Arrivé par le QR permanent : retour automatique à la salle d'attente pour l'activité suivante
  useEffect(() => { if (onSuite) { const t = setTimeout(onSuite, 8000); return () => clearTimeout(t) } }, [onSuite])
  return (
    <div className="ecran centre"><CheckCircle2 size={72} className="ok" aria-hidden /><h1>{texte}</h1>
      {onSuite ? <button className="principal plein" onClick={onSuite}>Activité suivante <ChevronRight /></button> : <p>Vous pouvez fermer cette page.</p>}
    </div>
  )
}

/* ---------- Questionnaire par lien ---------- */
function ParLien({ jeton, onSuite }) {
  const [q, setQ] = useState(null)
  const [erreur, setErreur] = useState('')
  const [intro, setIntro] = useState(true)
  const [fini, setFini] = useState(false)
  useEffect(() => { appel(`/p/api/q/${encodeURIComponent(jeton)}`).then(setQ, (e) => setErreur(e.message)) }, [jeton])
  if (erreur) return <div className="ecran centre"><XCircle size={64} aria-hidden /><h1>{erreur}</h1><p>Demandez un nouveau lien à votre formateur.</p></div>
  if (!q) return <div className="ecran centre"><Loader2 className="tourne" size={48} /></div>
  if (fini) return <Merci onSuite={onSuite} />
  if (intro && q.marque) return <div className="ecran centre sombre"><Chalumeau onFin={() => setIntro(false)} /><button className="passer" onClick={() => setIntro(false)}>Passer</button></div>
  return <Formulaire titre={q.titre} questions={q.questions} onEnvoyer={async (reponses, participant) => { await appel(`/p/api/q/${encodeURIComponent(jeton)}`, { participant, reponses }); setFini(true) }} />
}

/* ---------- Salle en direct ---------- */
function Direct({ codeInitial, onSuite }) {
  const [code, setCode] = useState(codeInitial || '')
  const [pseudo, setPseudo] = useState(() => sessionStorage.getItem('pseudo') || '')
  const [jeton, setJeton] = useState(() => (codeInitial ? sessionStorage.getItem('salle:' + codeInitial.toUpperCase()) : null))
  const [etat, setEtat] = useState(null)
  const [erreur, setErreur] = useState('')
  const [choix, setChoix] = useState({})
  const [envoye, setEnvoye] = useState(false)
  const C = code.toUpperCase()

  useEffect(() => {
    if (!jeton) return
    const es = new EventSource(`/p/api/salle/${C}/flux?p=${encodeURIComponent(jeton)}`)
    es.addEventListener('etat', (e) => setEtat(JSON.parse(e.data)))
    es.onerror = () => { if (es.readyState === 2) { sessionStorage.removeItem('salle:' + C); setJeton(null); setErreur('La salle est fermée ou votre connexion a expiré.') } }
    return () => es.close()
  }, [jeton, C])

  const rejoindre = async (e) => {
    e.preventDefault()
    setErreur('')
    try {
      const r = await appel(`/p/api/salle/${C}/rejoindre`, { pseudo })
      sessionStorage.setItem('salle:' + C, r.jeton)
      sessionStorage.setItem('pseudo', pseudo)
      setJeton(r.jeton)
      setEtat(r.etat)
    } catch (x) {
      setErreur(x.message)
    }
  }
  const repondre = async (reponse) => {
    setErreur('')
    try {
      await appel(`/p/api/salle/${C}/repondre`, { p: jeton, reponse })
      return true
    } catch (x) {
      setErreur(x.message)
      return false
    }
  }

  if (!jeton)
    return (
      <form className="ecran" onSubmit={rejoindre}>
        <h1>Rejoindre la salle</h1>
        <label htmlFor="code">Code affiché à l’écran</label>
        <input id="code" type="text" inputMode="text" autoCapitalize="characters" autoComplete="off" required pattern="[A-Za-z0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, ''))} className="grand-code" />
        <label htmlFor="pseudo">Votre prénom et l’initiale de votre nom</label>
        <input id="pseudo" type="text" autoFocus={code.length === 6} autoComplete="given-name" required minLength={2} maxLength={40} placeholder="Ex. : Kévin G." value={pseudo} onChange={(e) => setPseudo(e.target.value)} />
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button className="principal plein">Entrer <ChevronRight /></button>
      </form>
    )
  if (!etat) return <div className="ecran centre"><Loader2 className="tourne" size={48} /></div>

  if (etat.etat === 'attente')
    return <div className="ecran centre sombre"><Users size={56} className="or" aria-hidden /><h1>Vous êtes dans la salle</h1><p aria-live="polite">{etat.participants} participant{etat.participants > 1 ? 's' : ''} connecté{etat.participants > 1 ? 's' : ''}.<br />Le formateur va lancer : regardez votre écran.</p><div className="points" aria-hidden><span /><span /><span /></div></div>
  if (etat.etat === 'intro')
    return <div className="ecran centre sombre">{etat.marque ? <Chalumeau onFin={() => {}} /> : <><Loader2 className="tourne or" size={56} /><h1>C’est parti…</h1></>}</div>
  if (etat.etat === 'fin') return <Merci texte="Merci pour votre participation !" onSuite={onSuite} />

  // Mode libre (évaluation à chaud en salle) : tout le questionnaire
  if (etat.mode === 'libre' && etat.questionnaire)
    return envoye ? <Merci onSuite={onSuite} /> : <Formulaire titre={etat.titre} questions={etat.questionnaire.questions} demanderNom={false} onEnvoyer={async (rep) => { await appel(`/p/api/salle/${C}/repondre`, { p: jeton, reponse: rep }); setEnvoye(true) }} />

  // Mode piloté (quiz) : une question à la fois
  const q = etat.question
  if (!q) return <div className="ecran centre"><Loader2 className="tourne" size={48} /></div>
  const moi = choix[q.id]
  if (etat.etat === 'correction') {
    const bon = etat.correction.bonne
    const juste = moi !== undefined && bon !== null && moi === bon
    return (
      <div className={'ecran centre ' + (bon === null ? '' : juste ? 'juste' : 'faux')}>
        {bon !== null && (juste ? <CheckCircle2 size={80} aria-hidden /> : <XCircle size={80} aria-hidden />)}
        <h1>{bon === null ? 'Merci !' : juste ? 'Bonne réponse !' : moi === undefined ? 'Pas de réponse' : 'Pas tout à fait…'}</h1>
        {bon !== null && <p className="bonne">La réponse : <strong>{q.options[bon]}</strong></p>}
        {etat.correction.explication && <p>{etat.correction.explication}</p>}
      </div>
    )
  }
  return (
    <div className="ecran">
      <p className="compteur">Question {q.numero} / {q.total}</p>
      <h2>{q.libelle}</h2>
      {moi !== undefined ? (
        <div className="centre"><CheckCircle2 size={56} className="ok" aria-hidden /><p aria-live="polite">Réponse envoyée. Attendez la correction…</p></div>
      ) : (
        <div className="choix quiz">
          {q.options.map((o, i) => (
            <button key={i} type="button" className={'opt-' + i} onClick={async () => { if (await repondre(i)) setChoix({ ...choix, [q.id]: i }) }}>
              <span className="lettre">{String.fromCharCode(65 + i)}</span> {o}
            </button>
          ))}
        </div>
      )}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div>
  )
}

/* ---------- QR permanent (collé dans le PowerPoint) ----------
   Le stagiaire scanne une seule fois : la page attend que le formateur ouvre une activité (quiz, évaluation…),
   y entre toute seule, puis revient en attente pour la suivante. */
function Porte({ jeton }) {
  const [cible, setCible] = useState(null)
  const [erreur, setErreur] = useState('')
  const [tour, setTour] = useState(0)
  useEffect(() => {
    let fini = false
    let attente = 2500
    let minuteur
    const sonder = async () => {
      try {
        const r = await appel(`/p/api/porte/${encodeURIComponent(jeton)}`)
        if (fini) return
        const faits = JSON.parse(sessionStorage.getItem('faits') || '[]')
        if (!r.attente && !faits.includes(r.cle)) return setCible(r)
        setCible((c) => ({ attente: true, titre: r.attente ? r.titre : c?.titre }))
      } catch (x) {
        if (fini) return
        if (/plus actif/.test(x.message)) return setErreur(x.message)
      }
      attente = Math.min(attente * 1.3, 10000) // de 2,5 s à 10 s : léger pour le Wi-Fi de la salle
      minuteur = setTimeout(sonder, document.hidden ? 15000 : attente)
    }
    sonder()
    return () => { fini = true; clearTimeout(minuteur) }
  }, [jeton, tour])
  // Activité terminée : on la note pour ne pas y revenir, puis retour en salle d'attente
  const suite = () => {
    const faits = JSON.parse(sessionStorage.getItem('faits') || '[]')
    if (cible?.cle) sessionStorage.setItem('faits', JSON.stringify([...faits, cible.cle].slice(-30)))
    setCible(null)
    setTour((n) => n + 1)
  }
  if (erreur) return <div className="ecran centre"><XCircle size={64} aria-hidden /><h1>{erreur}</h1><p>Demandez le nouveau QR code à votre formateur.</p></div>
  if (cible?.salle) return <Direct key={cible.salle} codeInitial={cible.salle} onSuite={suite} />
  if (cible?.q) return <ParLien key={cible.q} jeton={cible.q} onSuite={suite} />
  return (
    <div className="ecran centre sombre">
      <Users size={56} className="or" aria-hidden />
      <h1>Bienvenue{cible?.titre ? ' !' : ''}</h1>
      {cible?.titre && <p>{cible.titre}</p>}
      <p aria-live="polite">Gardez cette page ouverte : elle s’ouvrira toute seule dès que votre formateur lancera l’activité.</p>
      <div className="points" aria-hidden><span /><span /><span /></div>
    </div>
  )
}

export default function Apprenant() {
  const params = useMemo(() => new URLSearchParams(location.search), [])
  useEffect(() => { document.title = 'Questionnaire' }, [])
  const porte = params.get('f') || params.get('g')
  const ecran = params.get('s') ? <Signature jeton={params.get('s')} />
    : params.get('e') ? <Espace jeton={params.get('e')} fo={params.get('fo')} />
    : params.has('sessions') ? <Sessions />
    : porte ? <Porte jeton={porte} />
    : params.get('q') ? <ParLien jeton={params.get('q')} />
    : <Direct codeInitial={params.get('salle') || ''} />
  return (
    <>
      <a className="aller-contenu" href="#contenu">Aller au contenu</a>
      <BarrePublique />
      <main className="apprenant" id="contenu" tabIndex={-1}>{ecran}</main>
    </>
  )
}
