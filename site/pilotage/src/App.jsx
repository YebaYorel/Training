import { useCallback, useEffect, useState } from 'react'
import { BookOpenCheck, CalendarCheck2, FileSignature, Mic, Receipt, ScrollText, Send, Settings, ShieldCheck, Users, LogOut, KeyRound, Loader2, Menu, X, ClipboardCheck, Landmark, Inbox, Stethoscope, Bot, Siren, Stamp } from 'lucide-react'
import logo from '../../public/media/logo-yeba.png'
import { api, quandDeconnecte } from './api.js'
import { Chargement, Erreur, useCharger, useNotifier } from './ui.jsx'
import Tableau from './Tableau.jsx'
import Formations from './Formations.jsx'
import Validations from './Validations.jsx'
import Factures from './Factures.jsx'
import Audits from './Audits.jsx'
import Sequencage from './Sequencage.jsx'
import Personnes from './Personnes.jsx'
import Reglages from './Reglages.jsx'
import Journal from './Journal.jsx'
import Qualite from './Qualite.jsx'
import Administratif from './Administratif.jsx'
import Inscriptions from './Inscriptions.jsx'
import Diagnostic from './Diagnostic.jsx'
import Projets from './Projets.jsx'
import Alertes from './Alertes.jsx'
import Signer from './Signer.jsx'
import { BarreAccessibilite } from './Accessibilite.jsx'
import { MARQUE } from './marque.js'

const MODULES = [
  { cle: 'tableau', titre: 'Aujourd’hui', icone: CalendarCheck2, C: Tableau },
  { cle: 'formations', titre: 'Formations', icone: BookOpenCheck, C: Formations },
  { cle: 'alertes', titre: 'Alertes', icone: Siren, C: Alertes },
  { cle: 'signer', titre: 'À signer', icone: Stamp, C: Signer },
  { cle: 'validations', titre: 'À valider', icone: Send, C: Validations },
  { cle: 'inscriptions', titre: 'Inscriptions', icone: Inbox, C: Inscriptions },
  { cle: 'factures', titre: 'Factures', icone: Receipt, C: Factures },
  { cle: 'administratif', titre: 'Administratif', icone: Landmark, C: Administratif },
  { cle: 'qualite', titre: 'Qualité', icone: ClipboardCheck, C: Qualite },
  { cle: 'audits', titre: 'Audits & devis', icone: Mic, C: Audits },
  { cle: 'sequencage', titre: 'Séquençage', icone: FileSignature, C: Sequencage },
  { cle: 'personnes', titre: 'Stagiaires', icone: Users, C: Personnes },
  { cle: 'diagnostic', titre: 'Diagnostic', icone: Stethoscope, C: Diagnostic },
  { cle: 'projets', titre: 'Projets (agents IA)', icone: Bot, C: Projets },
  { cle: 'reglages', titre: 'Réglages', icone: Settings, C: Reglages },
  { cle: 'journal', titre: 'Journal de preuves', icone: ScrollText, C: Journal },
]

function Connexion({ deuxFacteurs, onConnecte }) {
  const [mdp, setMdp] = useState('')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const envoyer = async (e) => {
    e.preventDefault()
    setOccupe(true)
    setErreur('')
    try {
      await api.connexion(mdp, code)
      setMdp('')
      onConnecte()
    } catch (x) {
      setErreur(x.message)
    } finally {
      setOccupe(false)
    }
  }
  return (
    <main className="connexion">
      <div className="reseau-points" aria-hidden />
      <form className="carte" onSubmit={envoyer}>
        <img src={logo} alt="YEBA FORMATIONS" />
        <h1 style={{ textAlign: 'center', fontSize: '1.5rem' }}>{MARQUE}</h1>
        <div className="filet-or" style={{ margin: '0 auto 18px' }} />
        <Erreur texte={erreur} />
        <div className="champ">
          <label htmlFor="mdp">Phrase de passe</label>
          <input id="mdp" type="password" autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required minLength={12} maxLength={128} />
        </div>
        {deuxFacteurs && (
          <div className="champ">
            <label htmlFor="code">Code de votre application d’authentification</label>
            <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          </div>
        )}
        <button className="bouton" style={{ width: '100%' }} disabled={occupe}>
          {occupe ? <Loader2 className="tourne" /> : <KeyRound />} Entrer
        </button>
        <p style={{ marginTop: 14, fontSize: '0.85rem', color: 'var(--gris)', display: 'flex', gap: 6 }}>
          <ShieldCheck size={18} aria-hidden /> Session fermée après 30 minutes d’inactivité. 5 essais maximum par quart d’heure.
        </p>
      </form>
    </main>
  )
}

export default function App() {
  const etat = useCharger(() => api.etat())
  const [module, setModule] = useState(() => (location.hash.slice(1).split('/')[0] || 'tableau'))
  const [cible, setCible] = useState(() => location.hash.slice(1).split('/')[1] || null)
  const [compteur, setCompteur] = useState(0)
  const [voyants, setVoyants] = useState(null)
  const notifier = useNotifier()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const deconnecte = useCallback(() => etat.recharger(), [etat.recharger])
  useEffect(() => quandDeconnecte(deconnecte), [deconnecte])
  useEffect(() => {
    const surHash = () => {
      const [m, c] = location.hash.slice(1).split('/')
      setModule(m || 'tableau')
      setCible(c || null)
      setMenuOuvert(false)
      // Accessibilité : après un changement d'écran, le focus va au contenu (lecteurs d'écran, clavier)
      requestAnimationFrame(() => document.getElementById('contenu')?.focus({ preventScroll: true }))
      scrollTo(0, 0)
    }
    addEventListener('hashchange', surHash)
    return () => removeEventListener('hashchange', surHash)
  }, [])
  useEffect(() => {
    if (!menuOuvert) return
    const echap = (e) => e.key === 'Escape' && setMenuOuvert(false)
    document.addEventListener('keydown', echap)
    return () => document.removeEventListener('keydown', echap)
  }, [menuOuvert])
  useEffect(() => {
    if (!etat.donnees?.connecte) return
    const rafraichir = () => api.tableau().then((t) => { setCompteur(t.envoisAValider); setVoyants(t.voyants ? { ...t.voyants, nonLus: t.evenementsNonLus } : null) }).catch(() => {})
    rafraichir()
    const i = setInterval(rafraichir, 60000)
    return () => clearInterval(i)
  }, [etat.donnees?.connecte, module])

  // Temps réel : chaque signature, émargement, formulaire, « tout le monde a signé » arrive ici à l'instant
  useEffect(() => {
    if (!etat.donnees?.connecte || !('EventSource' in window)) return
    const es = new EventSource('/api/pilotage/evenements/flux', { withCredentials: true })
    es.addEventListener('evenement', (m) => {
      try {
        const e = JSON.parse(m.data)
        notifier(e.titre, e.niveau === 'alerte')
        setVoyants((v) => (v ? { ...v, nonLus: e.nonLus } : v))
        dispatchEvent(new CustomEvent('yeba:evenement', { detail: e }))
      } catch {
        /* message illisible : ignoré */
      }
    })
    return () => es.close()
  }, [etat.donnees?.connecte, notifier])

  if (etat.charge && !etat.donnees) return <Chargement />
  if (etat.erreur) return <Erreur texte={`Le serveur de ${MARQUE} ne répond pas : ` + etat.erreur} />
  if (!etat.donnees.connecte) return <Connexion deuxFacteurs={etat.donnees.deuxFacteurs} onConnecte={etat.recharger} />

  const aller = (m, c) => {
    location.hash = c ? `${m}/${c}` : m
  }
  const M = MODULES.find((x) => x.cle === module) || MODULES[0]
  document.title = `${M.titre} — ${MARQUE}`
  return (
    <div className={'coque' + (menuOuvert ? ' menu-ouvert' : '')}>
      <a className="aller-contenu" href="#contenu" onClick={(e) => { e.preventDefault(); document.getElementById('contenu')?.focus() }}>Aller au contenu</a>
      <header className="barre-mobile">
        <button className="bouton discret" aria-expanded={menuOuvert} aria-controls="menu-principal" onClick={() => setMenuOuvert(!menuOuvert)}>
          {menuOuvert ? <X aria-hidden /> : <Menu aria-hidden />} <span>{menuOuvert ? 'Fermer' : 'Menu'}</span>
          {!menuOuvert && compteur > 0 && <span className="pastille" aria-label={`${compteur} envoi(s) à valider`}>{compteur}</span>}
        </button>
        <strong className="titre-mobile">{M.titre}</strong>
        <img src={logo} alt="YEBA FORMATIONS" className="logo-mobile" />
      </header>
      {menuOuvert && <div className="voile" aria-hidden onClick={() => setMenuOuvert(false)} />}
      <nav className="menu" id="menu-principal" aria-label="Modules">
        <div className="menu-marque">
          <img src={logo} alt="" />
          <div>
            <strong>YEBA FORMATIONS</strong>
            <span>{MARQUE}</span>
          </div>
        </div>
        {MODULES.map(({ cle, titre, icone: I }) => (
          <button key={cle} aria-current={cle === M.cle ? 'page' : undefined} onClick={() => { setMenuOuvert(false); aller(cle) }}>
            <I size={20} aria-hidden /> {titre}
            {cle === 'validations' && compteur > 0 && <span className="pastille" aria-label={`${compteur} en attente`}>{compteur}</span>}
            {cle === 'alertes' && voyants && voyants.critique + (voyants.nonLus || 0) > 0 && <span className="pastille" aria-label={`${voyants.critique} alerte(s) critique(s), ${voyants.nonLus || 0} événement(s) non lu(s)`}>{voyants.critique + (voyants.nonLus || 0)}</span>}
            {cle === 'signer' && voyants?.aSigner > 0 && <span className="pastille" aria-label={`${voyants.aSigner} document(s) à signer`}>{voyants.aSigner}</span>}
          </button>
        ))}
        <div className="menu-bas">
          <button onClick={() => api.deconnexion().finally(etat.recharger)}>
            <LogOut size={20} aria-hidden /> Se déconnecter
          </button>
        </div>
      </nav>
      <div className="colonne">
        <BarreAccessibilite />
        <main className="contenu" id="contenu" tabIndex={-1}>
          <M.C cible={cible} aller={aller} services={etat.donnees.services} referentiels={etat.donnees} voyants={voyants} />
        </main>
      </div>
    </div>
  )
}
