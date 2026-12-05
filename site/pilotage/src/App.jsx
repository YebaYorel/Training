import { useCallback, useEffect, useState } from 'react'
import { BookOpenCheck, CalendarCheck2, FileSignature, Mic, Receipt, ScrollText, Send, Settings, ShieldCheck, Users, LogOut, KeyRound, Loader2 } from 'lucide-react'
import logo from '../../public/media/logo-yeba.png'
import { api, quandDeconnecte } from './api.js'
import { Chargement, Erreur, useCharger } from './ui.jsx'
import Tableau from './Tableau.jsx'
import Formations from './Formations.jsx'
import Validations from './Validations.jsx'
import Factures from './Factures.jsx'
import Audits from './Audits.jsx'
import Sequencage from './Sequencage.jsx'
import Personnes from './Personnes.jsx'
import Reglages from './Reglages.jsx'
import Journal from './Journal.jsx'

const MODULES = [
  { cle: 'tableau', titre: 'Aujourd’hui', icone: CalendarCheck2, C: Tableau },
  { cle: 'formations', titre: 'Formations', icone: BookOpenCheck, C: Formations },
  { cle: 'validations', titre: 'À valider', icone: Send, C: Validations },
  { cle: 'factures', titre: 'Factures', icone: Receipt, C: Factures },
  { cle: 'audits', titre: 'Audits & devis', icone: Mic, C: Audits },
  { cle: 'sequencage', titre: 'Séquençage', icone: FileSignature, C: Sequencage },
  { cle: 'personnes', titre: 'Stagiaires', icone: Users, C: Personnes },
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
        <h1 style={{ textAlign: 'center', fontSize: '1.5rem' }}>Pilotage</h1>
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
  const deconnecte = useCallback(() => etat.recharger(), [etat.recharger])
  useEffect(() => quandDeconnecte(deconnecte), [deconnecte])
  useEffect(() => {
    const surHash = () => {
      const [m, c] = location.hash.slice(1).split('/')
      setModule(m || 'tableau')
      setCible(c || null)
    }
    addEventListener('hashchange', surHash)
    return () => removeEventListener('hashchange', surHash)
  }, [])
  useEffect(() => {
    if (!etat.donnees?.connecte) return
    const rafraichir = () => api.tableau().then((t) => setCompteur(t.envoisAValider)).catch(() => {})
    rafraichir()
    const i = setInterval(rafraichir, 60000)
    return () => clearInterval(i)
  }, [etat.donnees?.connecte, module])

  if (etat.charge && !etat.donnees) return <Chargement />
  if (etat.erreur) return <Erreur texte={'Le moteur Pilotage ne répond pas : ' + etat.erreur} />
  if (!etat.donnees.connecte) return <Connexion deuxFacteurs={etat.donnees.deuxFacteurs} onConnecte={etat.recharger} />

  const aller = (m, c) => {
    location.hash = c ? `${m}/${c}` : m
  }
  const M = MODULES.find((x) => x.cle === module) || MODULES[0]
  return (
    <div className="coque">
      <nav className="menu" aria-label="Modules">
        <div className="menu-marque">
          <img src={logo} alt="" />
          <div>
            <strong>YEBA FORMATIONS</strong>
            <span>Pilotage</span>
          </div>
        </div>
        {MODULES.map(({ cle, titre, icone: I }) => (
          <button key={cle} aria-current={cle === M.cle ? 'page' : undefined} onClick={() => aller(cle)}>
            <I size={20} aria-hidden /> {titre}
            {cle === 'validations' && compteur > 0 && <span className="pastille" aria-label={`${compteur} en attente`}>{compteur}</span>}
          </button>
        ))}
        <div className="menu-bas">
          <button onClick={() => api.deconnexion().finally(etat.recharger)}>
            <LogOut size={20} aria-hidden /> Se déconnecter
          </button>
        </div>
      </nav>
      <main className="contenu" id="contenu">
        <M.C cible={cible} aller={aller} services={etat.donnees.services} referentiels={etat.donnees} />
      </main>
    </div>
  )
}
