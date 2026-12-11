import { Bot, Copy, ShieldCheck, Wrench } from 'lucide-react'
import { api } from './api.js'
import { Chargement, Erreur, Loi, useCharger, useNotifier } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

/** Projets : l'équipe d'agents IA (dossier .claude/agents). Lecture seule : les agents se lancent depuis Claude Code. */
export default function Projets() {
  const a = useCharger(() => api.agents())
  const notifier = useNotifier()
  if (a.charge && !a.donnees) return <Chargement />
  if (a.erreur) return <Erreur texte={a.erreur} />
  const copier = (t, quoi) => navigator.clipboard.writeText(t).then(() => notifier(`${quoi} copié.`), () => notifier('Copie impossible : sélectionnez le texte à la main.', true))
  return (
    <>
      <div className="entete">
        <div><h1>Projets : équipe d’agents IA</h1><div className="filet-or" /><p>Chaque agent est un spécialiste que vous appelez dans Claude Code (ou dans un projet Claude) pour une mission précise.</p></div>
        <Ecouter libelle="Écouter la page" petit={false} />
      </div>
      <div className="alerte vert">
        <ShieldCheck aria-hidden />
        <div>
          <strong>Vous décidez toujours en dernier.</strong> Les agents n’ont aucun outil d’envoi : ils préparent, proposent, vérifient. Tout e-mail, publication ou dépense passe par votre « oui » (file « À valider » du Pilotage, ou confirmation dans la conversation).
          <div className="boutons" style={{ marginTop: 6 }}><Loi>IA Act art. 50 : transparence, relecture humaine</Loi><Loi>RGPD : aucune donnée de stagiaire hors UE</Loi></div>
        </div>
      </div>
      {!a.donnees.length && <p className="vide">Aucun agent trouvé dans le dossier .claude/agents.</p>}
      <div className="grille g2">
        {a.donnees.map((x) => (
          <article className="carte agent" key={x.id}>
            <div className="carte-titre"><h2><Bot aria-hidden /> {x.nom.replace(/^yeba-/, '').replace(/-/g, ' ')}</h2></div>
            <p>{x.description}</p>
            {x.outils && <p className="aide-texte"><Wrench size={16} aria-hidden /> Outils : {x.outils}</p>}
            <details>
              <summary>Consignes complètes</summary>
              <pre className="consignes" tabIndex={0} aria-label={`Consignes de ${x.nom}`}>{x.consignes}</pre>
            </details>
            <div className="boutons" style={{ marginTop: 10 }}>
              <button className="bouton secondaire petit" onClick={() => copier(`Utilise l’agent ${x.nom} pour : `, 'Appel')}><Copy size={16} aria-hidden /> Copier l’appel</button>
              <button className="bouton secondaire petit" onClick={() => copier(x.consignes, 'Consignes')}><Copy size={16} aria-hidden /> Copier les consignes</button>
              <Ecouter texte={`${x.nom.replace(/-/g, ' ')}. ${x.description}`} libelle="Écouter" />
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
