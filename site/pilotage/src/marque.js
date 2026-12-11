// Nom de la plateforme : « YEBA Center » (décision d'Aurélien, déc. 2026). Visible des stagiaires et clients
// (espace, émargement, questionnaires, signatures) — sauf en marque blanche, où aucune trace de YEBA n'apparaît.
// Le « Pilotage » (artifact) reste le centre de contrôle privé d'Aurélien.
export const MARQUE = 'YEBA Center'

// Site vitrine relié à YEBA Center (avis, indicateurs, inscriptions). Remplaçable au build : VITE_SITE_URL=https://…
export const SITE_URL = (import.meta.env?.VITE_SITE_URL || 'https://www.yebaformations.re').replace(/\/$/, '')
