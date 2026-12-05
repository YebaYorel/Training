import { Stethoscope, CheckCircle2, CircleDashed, MinusCircle, ArrowRight, ListPlus, RotateCcw } from 'lucide-react'
import { api } from './api.js'
import { Chargement, Erreur, Loi, useAction, useCharger } from './ui.jsx'
import { Ecouter } from './Accessibilite.jsx'

const ETATS = {
  ok: ['En ordre', 'vert', CheckCircle2],
  a_faire: ['À faire', 'orange', CircleDashed],
  non_concerne: ['Non concerné', '', MinusCircle],
}
const MODULES = { reglages: 'Réglages', qualite: 'Qualité', administratif: 'Administratif', formations: 'Formations' }

/** « Mon entreprise est-elle un organisme de formation à part entière ? » : chaque obligation, sa base et son état. */
export default function Diagnostic({ aller }) {
  const d = useCharger(() => api.diagnostic())
  const [agir, occupe] = useAction()
  if (d.charge && !d.donnees) return <Chargement />
  if (d.erreur) return <Erreur texte={d.erreur} />
  const liste = d.donnees
  const concernes = liste.filter((v) => v.statut !== 'non_concerne')
  const ok = concernes.filter((v) => v.statut === 'ok').length
  const score = concernes.length ? Math.round((ok / concernes.length) * 100) : 0
  const themes = [...new Set(liste.map((v) => v.theme))]
  return (
    <>
      <div className="entete">
        <div><h1>Diagnostic de l’organisme</h1><div className="filet-or" /><p>Tout ce qu’un organisme de formation doit avoir, avec la règle, ce qui manque et où le corriger.</p></div>
        <Ecouter libelle="Écouter le diagnostic" petit={false} />
      </div>
      <section className="bandeau-sombre" style={{ marginBottom: 18 }}>
        <div className="reseau-points" aria-hidden />
        <h2 style={{ color: '#fff', margin: 0 }}><Stethoscope aria-hidden style={{ color: 'var(--or)', verticalAlign: 'middle' }} /> <span className="or">{score} %</span> des points applicables en ordre</h2>
        <p style={{ margin: '8px 0 12px' }}>{ok} sur {concernes.length} · {concernes.length - ok} à faire. Les points marqués « vérifié par vous » ne peuvent pas être contrôlés par le logiciel : cochez-les quand c’est fait.</p>
        <div className="progression or" aria-hidden><div style={{ width: `${score}%` }} /></div>
      </section>
      {themes.map((t) => (
        <section className="carte" key={t}>
          <h2>{t}</h2>
          <ul className="liste-registre">
            {liste.filter((v) => v.theme === t).map((v) => {
              const [lib, couleur, I] = ETATS[v.statut] || ETATS.a_faire
              return (
                <li key={v.cle}>
                  <div>
                    <strong><I size={18} aria-hidden style={{ verticalAlign: 'text-bottom', color: couleur ? `var(--${couleur})` : 'var(--gris)' }} /> {v.titre}</strong>
                    <div className="meta">
                      <span className={'etiquette ' + couleur}>{lib}</span>
                      {v.manuel && <span className="etiquette">vérifié par vous{v.coche?.date ? ` le ${new Date(v.coche.date).toLocaleDateString('fr-FR')}` : ''}</span>}
                      <Loi>{v.base}</Loi>
                    </div>
                    <p className="aide-texte" style={{ margin: '6px 0 0' }}>{v.pourquoi}{v.detail ? ` — ${v.detail}` : ''}</p>
                  </div>
                  <div className="boutons">
                    {v.manuel && (v.statut === 'ok'
                      ? <button className="bouton secondaire petit" disabled={occupe} onClick={async () => (await agir(() => api.cocherDiagnostic(v.cle, false))) && d.recharger()}><RotateCcw size={16} aria-hidden /> À refaire</button>
                      : <button className="bouton petit" disabled={occupe} onClick={async () => (await agir(() => api.cocherDiagnostic(v.cle, true), 'Noté comme fait.')) && d.recharger()}><CheckCircle2 size={16} aria-hidden /> C’est fait</button>)}
                    {v.statut === 'a_faire' && <button className="bouton secondaire petit" disabled={occupe} onClick={() => agir(() => api.tacheDiagnostic(v.cle), 'Ajouté à la to-do du jour.')}><ListPlus size={16} aria-hidden /> Dans ma to-do</button>}
                    {v.module && MODULES[v.module] && <button className="bouton discret petit" onClick={() => aller(v.module)}>{MODULES[v.module]} <ArrowRight size={16} aria-hidden /></button>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}
