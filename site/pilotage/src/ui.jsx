import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'

/* ---------- Notifications ---------- */
const Ctx = createContext(() => {})
export const useNotifier = () => useContext(Ctx)
export function Notifications({ children }) {
  const [msg, setMsg] = useState(null)
  const minuteur = useRef()
  const notifier = useCallback((texte, erreur = false) => {
    clearTimeout(minuteur.current)
    setMsg({ texte: String(texte?.message || texte), erreur })
    minuteur.current = setTimeout(() => setMsg(null), erreur ? 8000 : 4500)
  }, [])
  return (
    <Ctx.Provider value={notifier}>
      {children}
      <div role="status" aria-live="polite">
        {msg && (
          <div className={'toast' + (msg.erreur ? ' erreur' : '')} onClick={() => setMsg(null)}>
            {msg.texte}
          </div>
        )}
      </div>
    </Ctx.Provider>
  )
}

/** Charge une donnée, avec rechargement. */
export function useCharger(fn, deps = []) {
  const [etat, setEtat] = useState({ donnees: null, erreur: null, charge: true })
  const recharger = useCallback(async () => {
    setEtat((e) => ({ ...e, charge: true }))
    try {
      setEtat({ donnees: await fn(), erreur: null, charge: false })
    } catch (e) {
      setEtat({ donnees: null, erreur: e.message, charge: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    recharger()
  }, [recharger])
  return { ...etat, recharger }
}

/** Exécute une action avec retour à l'utilisateur ; renvoie le résultat ou null. */
export function useAction() {
  const notifier = useNotifier()
  const [occupe, setOccupe] = useState(false)
  const agir = useCallback(
    async (fn, succes) => {
      setOccupe(true)
      try {
        const r = await fn()
        if (succes) notifier(typeof succes === 'function' ? succes(r) : succes)
        return r
      } catch (e) {
        notifier(e.message, true)
        return null
      } finally {
        setOccupe(false)
      }
    },
    [notifier],
  )
  return [agir, occupe]
}

export const Chargement = ({ texte = 'Chargement…' }) => (
  <div className="chargement" role="status">
    <Loader2 className="tourne" aria-hidden /> {texte}
  </div>
)

export const Erreur = ({ texte }) => texte ? <div className="alerte rouge" role="alert">{texte}</div> : null

export function Modale({ titre, onFermer, children }) {
  const ref = useRef()
  useEffect(() => {
    const avant = document.activeElement
    ref.current?.querySelector('input, select, textarea, button')?.focus()
    const echap = (e) => e.key === 'Escape' && onFermer()
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('keydown', echap)
      avant?.focus?.()
    }
  }, [onFermer])
  return (
    <div className="modale-fond" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="modale" role="dialog" aria-modal="true" aria-label={titre} ref={ref}>
        <div className="carte-titre">
          <h2>{titre}</h2>
          <button className="bouton discret" onClick={onFermer} aria-label="Fermer">
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export const Champ = ({ label, aide, children, id }) => (
  <div className="champ">
    <label htmlFor={id}>{label}</label>
    {children}
    {aide && <small>{aide}</small>}
  </div>
)

/** Rappel réglementaire systématique (RGPD / IA Act / Qualiopi). */
export const Loi = ({ children }) => <span className="loi">{children}</span>
