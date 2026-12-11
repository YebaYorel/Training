import { useState } from 'react'
import { Users, GitMerge, Search } from 'lucide-react'
import { api } from './api.js'
import { Chargement, Erreur, useAction, useCharger, Loi } from './ui.jsx'

/** Fichier des stagiaires : chaque fiche n'est liée qu'aux formations où elle a été inscrite. */
export default function Personnes({ aller }) {
  const p = useCharger(() => Promise.all([api.personnes(), api.doublons()]))
  const [agir, occupe] = useAction()
  const [q, setQ] = useState('')
  if (p.charge && !p.donnees) return <Chargement />
  if (p.erreur) return <Erreur texte={p.erreur} />
  const [personnes, doublons] = p.donnees
  const liste = personnes.filter((x) => !q || `${x.nom} ${x.email} ${x.entreprise}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <div className="entete">
        <div><h1>Stagiaires</h1><div className="filet-or" /><p>Une personne, une fiche. Elle n’apparaît que dans les formations où tu l’as inscrite.</p></div>
        <div className="boutons"><Loi>RGPD : conservation à définir (formation + 5 ans proposé)</Loi></div>
      </div>
      {doublons.length > 0 && (
        <section className="carte">
          <div className="carte-titre"><h2><GitMerge aria-hidden /> Doublons possibles</h2><span className="etiquette orange">{doublons.length} à trancher</span></div>
          <p style={{ color: 'var(--gris)' }}>Rien n’est fusionné sans toi. Fusionner rattache toutes les formations à la fiche conservée.</p>
          {doublons.map((d, i) => (
            <div key={i} className="piece" style={{ gridTemplateColumns: '1fr auto' }}>
              <div><strong>{d.a.nom}</strong> ({d.a.entreprise || '—'}) et <strong>{d.b.nom}</strong> ({d.b.entreprise || '—'}) · {d.raison}</div>
              <button className="bouton secondaire petit" disabled={occupe} onClick={async () => confirm(`Fusionner « ${d.b.nom} » dans « ${d.a.nom} » ? Cette action se trace au journal et ne s’annule pas automatiquement.`) && (await agir(() => api.fusion(d.a.id, d.b.id), 'Fiches fusionnées.')) && p.recharger()}>C’est la même personne : fusionner</button>
            </div>
          ))}
        </section>
      )}
      <section className="carte">
        <div className="carte-titre">
          <h2><Users aria-hidden /> {personnes.length} fiche{personnes.length > 1 ? 's' : ''}</h2>
          <div style={{ position: 'relative', minWidth: 260 }}><Search size={18} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--gris)' }} aria-hidden /><input type="search" aria-label="Rechercher un stagiaire" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 38 }} /></div>
        </div>
        <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
          <thead><tr><th>Nom</th><th>E-mail</th><th>Téléphone</th><th>Entreprise</th><th>Formations</th></tr></thead>
          <tbody>{liste.map((x) => (
            <tr key={x.id}><td><strong>{x.nom}</strong></td><td>{x.email}</td><td>{x.telephone}</td><td>{x.entreprise}</td>
              <td>{x.formations.map((f) => <button key={f.id} className="etiquette" style={{ border: 0, cursor: 'pointer', margin: 2 }} onClick={() => aller('formations', f.id + ':stagiaires')}>{f.intitule}</button>)}</td></tr>
          ))}</tbody>
        </table></div>
      </section>
    </>
  )
}
