import { ShieldCheck, ShieldAlert } from 'lucide-react'
import { api } from './api.js'
import { Chargement, Erreur, useCharger, Loi } from './ui.jsx'

/** Journal chaîné : chaque ligne contient l'empreinte de la précédente ; toute modification a posteriori se voit. */
export default function Journal() {
  const j = useCharger(() => api.journal())
  if (j.charge && !j.donnees) return <Chargement />
  if (j.erreur) return <Erreur texte={j.erreur} />
  const { lignes, integrite } = j.donnees
  return (
    <>
      <div className="entete"><div><h1>Journal de preuves</h1><div className="filet-or" /><p>Qui a fait quoi, quand : émargements, envois, factures, validations. Utile en audit Qualiopi et en cas de contrôle.</p></div><Loi>RNQ indicateurs 11, 12, 32</Loi></div>
      <div className={'alerte ' + (integrite.ok ? 'vert' : 'rouge')}>
        {integrite.ok ? <ShieldCheck aria-hidden /> : <ShieldAlert aria-hidden />}
        {integrite.ok ? `Chaîne intègre : ${lignes.length} dernières entrées affichées, chaîne entière vérifiée, aucune modification après coup.` : `Rupture de la chaîne détectée à l’entrée n° ${integrite.rompuA} : une donnée a été modifiée hors du logiciel.`}
      </div>
      <section className="carte defilement" tabIndex={0} aria-label="Tableau (faire défiler horizontalement si besoin)">
        <table>
          <thead><tr><th>N°</th><th>Date</th><th>Acteur</th><th>Action</th><th>Détail</th></tr></thead>
          <tbody>{lignes.map((l) => (
            <tr key={l.n}><td className="nombre">{l.n}</td><td style={{ whiteSpace: 'nowrap' }}>{new Date(l.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })}</td><td>{l.acteur}</td><td><code>{l.action}</code></td><td><small style={{ wordBreak: 'break-word' }}>{typeof l.detail === 'string' ? l.detail : JSON.stringify(l.detail)}</small></td></tr>
          ))}</tbody>
        </table>
      </section>
    </>
  )
}
