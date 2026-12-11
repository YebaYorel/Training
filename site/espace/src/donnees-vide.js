// Le mode interne (lecture d'Airtable) est abandonné : YEBA Studio ne contient aucun lien vers la base YEBA.
export const proxyDisponible = async () => false
export const chargerDirect = async () => {
  throw new Error('Indisponible dans cette version.')
}
