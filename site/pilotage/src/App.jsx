import { useCallback, useEffect, useState } from 'react'
import { BookOpenCheck, CalendarCheck2, FileSignature, Mic, Receipt, ScrollText, Send, Settings, ShieldCheck, Users, LogOut, KeyRound, Loader2, Menu, X, ClipboardCheck, Landmark, Inbox, Stethoscope, Bot, Siren, Stamp, MessageSquareQuote, Globe, FlaskConical } from 'lucide-react'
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
import Tester from './Tester.jsx'
import Reglages from './Reglages.jsx'
import Journal from './Journal.jsx'
import Qualite from './Qualite.jsx'
import Administratif from './Administratif.jsx'
import Inscriptions from './Inscriptions.jsx'
import Diagnostic from './Diagnostic.jsx'
import Projets from './Projets.jsx'
import Alertes from './Alertes.jsx'
import Signer from './Signer.jsx'
import Avis from './Avis.jsx'
import { BarreAccessibilite } from './Accessibilite.jsx'
import { MARQUE, SITE_URL } from './marque.js'

// Les modules sont rangés en 4 familles, avec une phrase « à quoi ça sert » et des mots-clés
// pour la recherche rapide : on trouve un écran par ce qu'on veut faire, pas par son nom.
const GROUPES = ['Au quotidien', 'Mes formations', 'Gestion de l’organisme', 'Outils et réglages']
const MODULES = [
  { cle: 'tableau', groupe: 0, titre: 'Aujourd’hui', icone: CalendarCheck2, C: Tableau, aide: 'Ce qui se passe aujourd’hui et ce qui vous attend.', mots: 'accueil tableau de bord journée agenda' },
  { cle: 'validations', groupe: 0, titre: 'À valider', icone: Send, C: Validations, aide: 'Rien ne part sans votre accord : relisez puis envoyez.', mots: 'envoi mail courriel convocation facture devis brevo' },
  { cle: 'signer', groupe: 0, titre: 'À signer', icone: Stamp, C: Signer, aide: 'Vos signatures, celles attendues des clients et stagiaires.', mots: 'signature tampon convention contrat paraphe' },
  { cle: 'alertes', groupe: 0, titre: 'Alertes', icone: Siren, C: Alertes, aide: 'Ce qui cloche, du plus grave au moins grave.', mots: 'urgence problème retard rappel notification' },
  { cle: 'formations', groupe: 1, titre: 'Formations', icone: BookOpenCheck, C: Formations, aide: 'Vos sessions : dates, stagiaires, documents, émargement.', mots: 'session stage module inter intra convocation émargement programme' },
  { cle: 'inscriptions', groupe: 1, titre: 'Inscriptions', icone: Inbox, C: Inscriptions, aide: 'Demandes reçues en ligne pour vos sessions inter.', mots: 'demande candidature formulaire inscription' },
  { cle: 'personnes', groupe: 1, titre: 'Stagiaires', icone: Users, C: Personnes, aide: 'Une fiche par personne formée.', mots: 'apprenant participant personne élève handicap' },
  { cle: 'sequencage', groupe: 1, titre: 'Séquençage', icone: FileSignature, C: Sequencage, aide: 'Le déroulé pédagogique minute par minute.', mots: 'déroulé pédagogie progression objectifs bloom programme' },
  { cle: 'tester', groupe: 1, titre: 'Tester', icone: FlaskConical, C: Tester, aide: 'Essayez vous-même émargement, quiz et évaluations, sur une session fictive.', mots: 'test essai bac à sable démo émargement quiz jeu évaluation chaud froid' },
  { cle: 'avis', groupe: 1, titre: 'Avis clients', icone: MessageSquareQuote, C: Avis, aide: 'Les avis reçus, affichés sur votre site avec l’accord des personnes.', mots: 'témoignage avis google recommandation site vitrine' },
  { cle: 'audits', groupe: 1, titre: 'Audits & devis', icone: Mic, C: Audits, aide: 'Entretiens clients (RGPD, IA) et devis qui en sortent.', mots: 'audit conseil devis client rgpd ia act enregistrement' },
  { cle: 'factures', groupe: 2, titre: 'Factures', icone: Receipt, C: Factures, aide: 'Factures, avoirs et paiements.', mots: 'facture paiement avoir encaissement opco argent' },
  { cle: 'administratif', groupe: 2, titre: 'Administratif', icone: Landmark, C: Administratif, aide: 'BPF, financements, factures électroniques.', mots: 'bpf bilan pédagogique financier déclaration opco cpf chorus' },
  { cle: 'qualite', groupe: 2, titre: 'Qualité', icone: ClipboardCheck, C: Qualite, aide: 'Les registres que l’auditeur Qualiopi demande.', mots: 'qualiopi réclamation amélioration satisfaction registre indicateur' },
  { cle: 'diagnostic', groupe: 2, titre: 'Diagnostic', icone: Stethoscope, C: Diagnostic, aide: 'Ce qui manque à l’organisme, et où le corriger.', mots: 'conformité contrôle obligation score manque' },
  { cle: 'journal', groupe: 2, titre: 'Journal de preuves', icone: ScrollText, C: Journal, aide: 'Qui a fait quoi, quand : la trace pour l’audit.', mots: 'historique trace preuve log contrôle' },
  { cle: 'projets', groupe: 3, titre: 'Agents IA', icone: Bot, C: Projets, aide: 'Vos assistants spécialisés, appelés dans Claude.', mots: 'projets agents ia claude automatisation' },
  { cle: 'reglages', groupe: 3, titre: 'Réglages', icone: Settings, C: Reglages, aide: 'Organisme, envois (Brevo), connexions, sécurité.', mots: 'paramètres configuration brevo siret nda logo compte' },
]

// Recherche tolérante : sans accents ni majuscules
const plat = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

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
  const [recherche, setRecherche] = useState('')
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
    const raccourci = (e) => {
      const ecrit = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !ecrit)) {
        e.preventDefault()
        setMenuOuvert(true)
        requestAnimationFrame(() => document.getElementById('trouver')?.focus())
      }
    }
    document.addEventListener('keydown', raccourci)
    return () => document.removeEventListener('keydown', raccourci)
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
  const q = plat(recherche.trim())
  const visibles = q ? MODULES.filter((x) => plat(`${x.titre} ${x.aide} ${x.mots} ${GROUPES[x.groupe]}`).includes(q)) : MODULES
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
        <div className="trouver" role="search">
          <label htmlFor="trouver">Trouver un écran</label>
          <input
            id="trouver"
            type="search"
            placeholder="Ex. : facture, signature, BPF…"
            autoComplete="off"
            value={recherche}
            aria-describedby="trouver-aide"
            onChange={(e) => setRecherche(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visibles[0]) { setRecherche(''); setMenuOuvert(false); aller(visibles[0].cle) }
              if (e.key === 'Escape') setRecherche('')
            }}
          />
          <span id="trouver-aide" className="trouver-aide">Raccourci : Ctrl + K. Entrée ouvre le premier résultat.</span>
        </div>
        {visibles.length === 0 && <p className="trouver-vide">Aucun écran ne correspond. Essayez un autre mot.</p>}
        {GROUPES.map((g, i) => {
          const liste = visibles.filter((x) => x.groupe === i)
          if (!liste.length) return null
          return (
            <div className="menu-groupe" key={g} role="group" aria-labelledby={`groupe-${i}`}>
              <h2 id={`groupe-${i}`}>{g}</h2>
              {liste.map(({ cle, titre, aide, icone: I }) => (
                <button key={cle} title={aide} aria-current={cle === M.cle ? 'page' : undefined} onClick={() => { setRecherche(''); setMenuOuvert(false); aller(cle) }}>
                  <I size={20} aria-hidden />
                  <span className="menu-libelle">
                    {titre}
                    {recherche && <small>{aide}</small>}
                  </span>
                  {cle === 'validations' && compteur > 0 && <span className="pastille" aria-label={`${compteur} en attente`}>{compteur}</span>}
                  {cle === 'alertes' && voyants && voyants.critique + (voyants.nonLus || 0) > 0 && <span className="pastille" aria-label={`${voyants.critique} alerte(s) critique(s), ${voyants.nonLus || 0} événement(s) non lu(s)`}>{voyants.critique + (voyants.nonLus || 0)}</span>}
                  {cle === 'signer' && voyants?.aSigner > 0 && <span className="pastille" aria-label={`${voyants.aSigner} document(s) à signer`}>{voyants.aSigner}</span>}
                </button>
              ))}
            </div>
          )
        })}
        <div className="menu-bas">
          <a className="menu-lien" href={SITE_URL} target="_blank" rel="noopener noreferrer">
            <Globe size={20} aria-hidden /> Mon site YEBA FORMATIONS
          </a>
          <button onClick={() => api.deconnexion().finally(etat.recharger)}>
            <LogOut size={20} aria-hidden /> Se déconnecter
          </button>
        </div>
      </nav>
      <div className="colonne">
        <BarreAccessibilite />
        <main className="contenu" id="contenu" tabIndex={-1}>
          {!cible && (
            <p className="fil-ariane">
              <span>{GROUPES[M.groupe]}</span> <span aria-hidden>›</span> <strong>{M.titre}</strong> <span className="fil-aide">— {M.aide}</span>
            </p>
          )}
          <M.C cible={cible} aller={aller} services={etat.donnees.services} referentiels={etat.donnees} voyants={voyants} />
        </main>
      </div>
    </div>
  )
}
