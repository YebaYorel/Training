import { FileDown, TrendingDown, Quote, Accessibility } from 'lucide-react'
import { api, ouvrirDocument } from './api.js'
import { Chargement, Erreur, Modale, useCharger, Loi } from './ui.jsx'

const pct = (v) => (v == null ? '—' : `${Math.round(v)} %`)

function Barres({ repartition, total }) {
  return repartition.map((r, i) => (
    <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 34%) 1fr 54px', gap: 10, alignItems: 'center', margin: '4px 0' }}>
      <span>{r.option}</span>
      <div className="progression" aria-hidden><div style={{ width: `${total ? (r.n / total) * 100 : 0}%` }} /></div>
      <span className="nombre">{r.n}</span>
    </div>
  ))
}

/** Résultats d'un questionnaire, façon sondage ; le PDF est rangé dans les preuves. */
export default function Analyse({ questionnaire, onFermer }) {
  const a = useCharger(() => api.analyse(questionnaire.id), [questionnaire.id])
  const b = useCharger(() => (questionnaire.type === 'positionnement' ? api.besoins(questionnaire.id) : Promise.resolve(null)), [questionnaire.id])
  const d = a.donnees
  return (
    <Modale titre={questionnaire.titre} onFermer={onFermer}>
      {a.charge && !d ? <Chargement /> : <Erreur texte={a.erreur} />}
      {d && (
        <>
          <div className="boutons" style={{ marginBottom: 14 }}>
            <span className="etiquette">{d.repondants} répondant{d.repondants > 1 ? 's' : ''}</span>
            <button className="bouton secondaire petit" onClick={() => ouvrirDocument(`/api/pilotage/questionnaires/${questionnaire.id}/rapport?format=pdf`)}><FileDown size={16} /> Rapport PDF</button>
            <Loi>RNQ indicateurs 11 et 30</Loi>
          </div>
          <div className="grille g3" style={{ marginBottom: 16 }}>
            {[['Satisfaction', d.indicateurs.satisfaction], ['Recommandation', d.indicateurs.recommandation], ['Objectifs atteints', d.indicateurs.objectifsAtteints], ['Mise en pratique', d.indicateurs.miseEnPratique], ['Réussite au quiz', d.indicateurs.reussite], ['Score moyen', d.indicateurs.scoreMoyen]]
              .filter(([, v]) => v != null)
              .map(([t, v]) => <div key={t} className="carte chiffre"><small>{t}</small><strong>{pct(v)}</strong></div>)}
          </div>
          {d.aTravailler.length > 0 && (
            <div className="alerte orange">
              <TrendingDown aria-hidden />
              <div><strong>À travailler</strong><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{d.aTravailler.map((x, i) => <li key={i}>{x.libelle} — {pct(x.taux)}</li>)}</ul></div>
            </div>
          )}
          {b.donnees && (
            <section className="carte" style={{ marginBottom: 16 }}>
              <h3>Besoins → objectifs pédagogiques</h3>
              {b.donnees.alerte && <div className="alerte rouge"><Accessibility aria-hidden /> {b.donnees.alerte}</div>}
              <div className="defilement" tabIndex={0} role="region" aria-label="Tableau (faire défiler horizontalement si besoin)"><table>
                <thead><tr><th>Objectif</th><th className="nombre">Niveau /5</th><th className="nombre">Faibles</th><th>Priorité</th><th>Adaptation proposée</th></tr></thead>
                <tbody>{b.donnees.objectifs.map((o, i) => <tr key={i}><td>{o.objectif}</td><td className="nombre">{o.niveauMoyen ?? '—'}</td><td className="nombre">{o.enDessousDe3}</td><td><span className={'etiquette ' + (o.priorite === 'haute' ? 'rouge' : o.priorite === 'moyenne' ? 'orange' : 'vert')}>{o.priorite}</span></td><td>{o.adaptation}</td></tr>)}</tbody>
              </table></div>
              {b.donnees.attentes.length > 0 && <><h4 style={{ marginTop: 12 }}>Attentes</h4><ul>{b.donnees.attentes.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
              {b.donnees.craintes.length > 0 && <><h4>Craintes</h4><ul>{b.donnees.craintes.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
            </section>
          )}
          {d.questions.map((x) => (
            <section key={x.id} style={{ borderTop: '1px solid var(--trait)', padding: '12px 0' }}>
              <h4 style={{ margin: '0 0 6px', color: 'var(--noir)', fontFamily: 'Inter' }}>{x.libelle}</h4>
              {x.repartition && <Barres repartition={x.repartition} total={x.repondants} />}
              {x.moyenne != null && <p style={{ margin: '4px 0 0', color: 'var(--gris)' }}>Moyenne {x.moyenne.toFixed(1)}{x.type === 'nps' ? '/10' : '/5'}{x.tauxSatisfaits != null ? ` · ${pct(x.tauxSatisfaits)} satisfaits` : ''}{x.nps != null ? ` · NPS ${x.nps}` : ''}</p>}
              {x.tauxBonnes != null && <p style={{ margin: '4px 0 0' }}>{pct(x.tauxBonnes)} de bonnes réponses</p>}
              {x.tauxOui != null && <p style={{ margin: 0 }}>Oui : {pct(x.tauxOui)}</p>}
              {x.verbatims?.length > 0 && <ul style={{ margin: 0, paddingLeft: 18 }}>{x.verbatims.map((v, i) => <li key={i}><Quote size={14} aria-hidden /> {v}</li>)}</ul>}
            </section>
          ))}
          {d.temoignages.length > 0 && <p className="alerte vert">{d.temoignages.length} témoignage(s) consenti(s) peuvent apparaître sur le site (réglable dans Réglages). <Loi>RGPD art. 6.1.a et 7</Loi></p>}
        </>
      )}
    </Modale>
  )
}
