// Novedades de NEXUSFERA: cada mejora o actualización se añade aquí (la más reciente primero) y se muestra en la app.
// Add each improvement at the top. `date` is ISO (YYYY-MM-DD). Text is [es, en, fr].
export type Update = { date: string; title: [string, string, string]; items: [string, string, string][] };

export const CHANGELOG: Update[] = [
  {
    date: '2026-12-23',
    title: ['Seguridad y novedades', 'Security and what’s new', 'Sécurité et nouveautés'],
    items: [
      ['Esta sección de Novedades: cada mejora de NEXUSFERA se muestra aquí.', 'This What’s new section: every NEXUSFERA improvement shows up here.', 'Cette section Nouveautés : chaque amélioration de NEXUSFERA y apparaît.'],
      ['Botón de parada de emergencia para Nexus y más protección frente a abusos.', 'Emergency stop for Nexus and stronger protection against abuse.', 'Arrêt d’urgence pour Nexus et meilleure protection contre les abus.'],
      ['Más proveedores de IA gratuitos y respuestas con «Continuar» y «Regenerar».', 'More free AI providers, plus “Continue” and “Regenerate” on answers.', 'Plus de fournisseurs d’IA gratuits, et « Continuer » / « Régénérer ».'],
    ],
  },
  {
    date: '2026-12-22',
    title: ['Vídeos, verificación y feed', 'Videos, verification and feed', 'Vidéos, vérification et fil'],
    items: [
      ['Sección de vídeos tipo feed vertical: me gusta, comentar, compartir, guardar, seguir y crear.', 'Short-video feed: like, comment, share, save, follow and create.', 'Fil de vidéos courtes : j’aime, commenter, partager, enregistrer, suivre et créer.'],
      ['Insignias de verificación para fundadores, especialistas, creadores, medios y cargos públicos.', 'Verification badges for founders, experts, creators, media and public figures.', 'Badges de vérification : fondateurs, spécialistes, créateurs, médias et personnalités.'],
      ['Cifrado de extremo a extremo entre adultos, con verificación de claves.', 'End-to-end encryption between adults, with key verification.', 'Chiffrement de bout en bout entre adultes, avec vérification des clés.'],
      ['Pestaña «General» con todos los temas, y buscador de personas.', 'A “General” tab with every topic, and a people search.', 'Onglet « Général » avec tous les thèmes, et recherche de personnes.'],
      ['Noticias que se actualizan solas y se instala como aplicación.', 'Self-updating news, and it installs as an app.', 'Actualités mises à jour automatiquement, et installation en tant qu’application.'],
    ],
  },
];
export const latestUpdate = CHANGELOG[0]?.date ?? '';
