// Novedades de NEXUSFERA: cada mejora o actualización se añade aquí (la más reciente primero) y se muestra en la app.
// Add each improvement at the top. `at` is the moment it was published, in UTC (`date -u +%FT%TZ`); the app shows it in each reader's time zone. Text is [es, en, fr].
// An `at` without the final Z is the reader's own clock (the Christmas surprise opens at everyone's local midnight).
// `after` (YYYY-MM-DD): hide the entry until that date in the reader's own time zone (used to keep a surprise).
// `gift`: a season token (e.g. 'xmas2026'); tapping the entry lets the reader claim that gift.
export type Update = { at: string; title: [string, string, string]; items: [string, string, string][]; after?: string; gift?: string };

export const CHANGELOG: Update[] = [
  {
    at: '2027-01-02T07:12:00Z',
    title: ['Suma gente a tu chat, sube fotos de tus guías y más seguridad', 'Add people to your chat, upload photos of handouts, and more security', 'Ajoute des membres, envoie des photos de tes documents, plus de sécurité'],
    items: [
      ['Quien creó un grupo puede agregar miembros; ven los mensajes desde que entran. Menores y adultos siguen sin mezclarse.', 'A group’s creator can add members; they see messages from when they join. Minors and adults still never mix.', 'La personne qui a créé un groupe peut ajouter des membres ; ils voient les messages à partir de leur arrivée. Mineurs et adultes ne sont toujours jamais mélangés.'],
      ['En Aprender y Académico puedes subir fotos o escaneos de apuntes y guías, si la lectura de imágenes está disponible.', 'In Learn and Academic you can upload photos or scans of notes and handouts, when image reading is available.', 'Dans Apprendre et Académique, tu peux envoyer des photos ou scans de notes, quand la lecture d’images est disponible.'],
      ['Reforzamos la revisión de archivos subidos y el cuidado de las claves.', 'We tightened upload checks and the handling of keys.', 'Nous avons renforcé le contrôle des fichiers envoyés et la gestion des clés.'],
    ],
  },
  {
    at: '2026-12-28T18:52:00Z',
    title: ['Los títulos largos ya no rompen la pantalla', 'Long titles no longer break the screen', 'Les titres longs ne cassent plus l’écran'],
    items: [['Los informes y trabajos con títulos largos se muestran en varias líneas, sin montarse sobre otras partes ni crear una barra para deslizar.', 'Reports and assignments with long titles now wrap onto several lines instead of overlapping other areas or forcing sideways scrolling.', 'Les rapports et travaux aux titres longs passent à la ligne, sans recouvrir d’autres zones ni créer de défilement horizontal.']],
  },
  {
    at: '2026-12-28T18:31:00Z',
    title: ['Invita a tu grupo', 'Invite your group', 'Invite ton groupe'],
    items: [['En tu comunidad hay un botón “Invitar” para mandar el enlace por WhatsApp o copiarlo. Quien no tenga cuenta llega a tu grupo al registrarse.', 'Your community now has an “Invite” button to send the link by WhatsApp or copy it. Someone without an account lands in your group after signing up.', 'Ta communauté a un bouton « Inviter » pour envoyer le lien par WhatsApp ou le copier. Une personne sans compte arrive dans ton groupe après son inscription.']],
  },
  {
    at: '2026-12-28T18:17:00Z',
    title: ['Trabajos en equipo, a un toque', 'Teamwork, one tap away', 'Le travail d’équipe en un geste'],
    items: [['El menú tiene ahora “Trabajos en equipo”: eliges tu comunidad o chat de grupo y planificas ahí mismo quién hace qué y para cuándo.', 'The menu now has “Teamwork”: pick your community or group chat and plan who does what, and by when.', 'Le menu propose « Travail d’équipe » : choisis ta communauté ou discussion de groupe et planifie qui fait quoi, et pour quand.']],
  },
  {
    at: '2026-12-28T17:46:00Z',
    title: ['Trabajos en grupo, exposiciones y una app más ligera', 'Group assignments, presentations and a lighter app', 'Travaux de groupe, exposés et une app plus légère'],
    items: [
      ['En tus comunidades y chats de grupo puedes repartir un trabajo por secciones, con responsable, fecha y estado, y unirlo en un borrador con cada referencia una sola vez.', 'In your communities and group chats you can split an assignment into sections, with a person, date and status, and assemble a draft that lists each reference once.', 'Dans tes communautés et discussions de groupe, répartis un travail en sections avec responsable, date et état, puis assemble un brouillon où chaque référence n’apparaît qu’une fois.'],
      ['En Académico, “Exposición” crea diapositivas y guion según tus minutos, y un jurado simulado te hace preguntas difíciles y evalúa tus respuestas.', 'In Academic, “Presentation” builds slides and a script for your time slot, and a mock jury asks hard questions and rates your answers.', 'Dans Académique, « Exposé » prépare diapos et texte selon ta durée, et un jury simulé pose des questions difficiles et évalue tes réponses.'],
      ['Las páginas cargan bastante menos al abrirse, y el feed, los comentarios, el horario y los videos van más fluidos en el teléfono.', 'Pages load much less when they open, and the feed, comments, timetable and videos run smoother on phones.', 'Les pages chargent beaucoup moins à l’ouverture ; le fil, les commentaires, l’emploi du temps et les vidéos sont plus fluides.'],
    ],
  },
  {
    at: '2026-12-28T17:01:00Z',
    title: ['Las historias ya se ven', 'Stories show up again', 'Les stories s’affichent'],
    items: [['Arreglamos que las historias de otras personas salieran en negro, y que las portadas de perfil no se vieran.', 'Fixed: other people’s stories showed as a black screen, and profile covers did not appear.', 'Corrigé : les stories des autres apparaissaient en noir et les couvertures de profil ne s’affichaient pas.']],
  },
  {
    at: '2026-12-28T06:35:00Z',
    title: ['La IA aguanta mejor', 'Sturdier AI', 'Une IA plus solide'],
    items: [['Si un modelo de IA está saturado o desaparece, Nexusfera pasa antes a otro que sí responde.', 'If an AI model is busy or gone, Nexusfera now moves sooner to one that answers.', 'Si un modèle d’IA est saturé ou disparaît, Nexusfera passe plus vite à un autre qui répond.']],
  },
  {
    at: '2026-12-28T06:13:00Z',
    title: ['Sube lo que dejó tu docente', 'Upload what your teacher handed out', 'Ajoute les fichiers de ton enseignant'],
    items: [
      ['En Académico puedes adjuntar la guía, la rúbrica o la consigna (PDF, Word, PowerPoint o texto) y el informe, el laboratorio, el simulacro o el tutor siguen lo que pide.', 'In Academic you can attach the guide, rubric or assignment (PDF, Word, PowerPoint or text) and the report, lab, mock exam or tutor follows what it asks.', 'Dans Académique, joins le guide, le barème ou la consigne (PDF, Word, PowerPoint ou texte) : rapport, TP, examen blanc et tuteur suivent ce qui est demandé.'],
      ['Elige tu nivel (escuela, bachillerato o universidad) y todo se adapta: lenguaje, extensión, exigencia y seguridad en los laboratorios.', 'Pick your level (school, high school or university) and everything adapts: language, length, difficulty and lab safety.', 'Choisis ton niveau (école, lycée ou université) : langage, longueur, exigence et sécurité des TP s’adaptent.'],
      ['Además, las respuestas largas de la IA llegan antes, y reforzamos la seguridad del inicio de sesión, de los archivos y de los pagos.', 'Long AI answers also arrive sooner, and we tightened the security of sign-in, files and payments.', 'Les longues réponses de l’IA arrivent aussi plus vite, et la sécurité de la connexion, des fichiers et des paiements est renforcée.'],
    ],
  },
  {
    at: '2026-12-28T05:53:00Z',
    title: ['Asistencia académica: informes, parciales, laboratorios y tutor', 'Academic help: reports, mock exams, labs and a tutor', 'Aide académique : rapports, examens blancs, TP et tuteur'],
    items: [
      ['Informes largos por etapas: primero el esquema, luego cada sección, y al final un documento con citas APA 7 que puedes descargar o imprimir. Cada fuente aparece como verificada o por confirmar.', 'Long reports in stages: outline first, then each section, and a final document with APA 7 citations you can download or print. Every source is marked verified or to be confirmed.', 'Rapports longs par étapes : d’abord le plan, puis chaque section, et un document final avec citations APA 7 à télécharger ou imprimer. Chaque source est marquée vérifiée ou à confirmer.'],
      ['Simulacros de parcial con corrección y explicación de cada fallo, plantillas de laboratorio con checklist y un tutor que te da pistas antes de mostrar la solución.', 'Mock mid-terms with marking and an explanation of each mistake, lab templates with a checklist, and a tutor that gives hints before showing the solution.', 'Partiels blancs corrigés avec l’explication de chaque erreur, modèles de TP avec liste de contrôle et un tuteur qui donne des indices avant la solution.'],
    ],
  },
  {
    at: '2026-12-27T02:24:00Z',
    title: ['Llega Nexusfera Plus', 'Nexusfera Plus is coming', 'Nexusfera Plus arrive'],
    items: [
      ['Ya hay una sección “Plus” en el menú donde puedes ver qué incluye la suscripción: el triple de preguntas a la IA, una insignia en tu perfil y, sobre todo, apoyar a que Nexusfera siga gratis para todos. La compra se activa muy pronto.', 'There’s now a “Plus” section in the menu where you can see what the subscription includes: triple the AI questions, a profile badge, and above all helping keep Nexusfera free for everyone. Purchasing goes live very soon.', 'Il y a maintenant une section « Plus » dans le menu où tu peux voir ce qu’inclut l’abonnement : le triple de questions à l’IA, un badge sur ton profil et, surtout, aider à garder Nexusfera gratuit pour tous. L’achat arrive très bientôt.'],
    ],
  },
  {
    at: '2026-12-27T02:05:00Z',
    title: ['Instálala como app en tu teléfono', 'Install it as an app on your phone', 'Installe-la comme une app sur ton téléphone'],
    items: [
      ['Ya puedes instalar Nexusfera como app desde el navegador (menú → “Agregar a la pantalla de inicio”): se abre a pantalla completa, con su propio icono y sus accesos rápidos, y tus notas y repasos siguen funcionando sin conexión.', 'You can now install Nexusfera as an app from your browser (menu → “Add to Home Screen”): it opens full-screen, with its own icon and shortcuts, and your notes and reviews keep working offline.', 'Tu peux maintenant installer Nexusfera comme une app depuis le navigateur (menu → « Ajouter à l’écran d’accueil ») : elle s’ouvre en plein écran, avec son icône et ses raccourcis, et tes notes et révisions fonctionnent hors ligne.'],
    ],
  },
  {
    at: '2026-12-26T19:12:00Z',
    title: ['Primeros pasos para quien llega', 'First steps for newcomers', 'Premiers pas pour les nouveaux'],
    items: [
      ['Al entrar por primera vez verás en Inicio una tarjeta de “Primeros pasos” que te lleva directo a lo bueno: preguntarle a Nexus, armar tu horario, aprender con la IA y descubrir gente y temas. Se cierra cuando quieras y no vuelve a aparecer.', 'On your first visit, Home shows a “First steps” card that takes you straight to the good parts: ask Nexus, build your schedule, learn with AI, and discover people and topics. Close it whenever you like and it won’t come back.', 'À ta première visite, l’accueil affiche une carte « Premiers pas » qui te mène droit à l’essentiel : demander à Nexus, créer ton emploi du temps, apprendre avec l’IA et découvrir des gens et des thèmes. Ferme-la quand tu veux, elle ne revient pas.'],
    ],
  },
  {
    at: '2026-12-26T17:38:00Z',
    title: ['Buscador, exportación y avisos en tu espacio', 'Search, export and warnings in your space', 'Recherche, export et alertes dans ton espace'],
    items: [
      ['Nuevo buscador en Productividad: escribe y encuentra al instante tus notas, clases, exámenes, tareas, mazos, tarjetas y materiales, todo en un solo lugar.', 'New search box in Productivity: type and instantly find your notes, classes, exams, tasks, decks, cards and materials, all in one place.', 'Nouvelle recherche dans Productivité : saisis et retrouve aussitôt tes notes, cours, examens, tâches, paquets, cartes et supports, au même endroit.'],
      ['Exporta tu horario semanal a calendario (.ics, con las clases como eventos que se repiten y los exámenes) o a hoja de cálculo (.csv), y guarda cualquier nota como Markdown (.md).', 'Export your weekly schedule to a calendar (.ics, with classes as repeating events and exams) or a spreadsheet (.csv), and save any note as Markdown (.md).', 'Exporte ton emploi du temps vers un calendrier (.ics, les cours en événements récurrents et les examens) ou un tableur (.csv), et enregistre n’importe quelle note en Markdown (.md).'],
      ['En Citas puedes ir juntando tus referencias y exportar toda la bibliografía a un archivo; además te avisa si a una cita APA 7 le faltan datos recomendados (autor, año, editorial…).', 'In Citations you can collect your references and export the whole bibliography to a file; it also warns you when an APA 7 citation is missing recommended details (author, year, publisher…).', 'Dans Citations, rassemble tes références et exporte toute la bibliographie dans un fichier ; une alerte signale aussi les données recommandées manquantes d’une citation APA 7 (auteur, année, éditeur…).'],
      ['Al poner un examen, el Horario te avisa si choca con una clase o con otro examen a esa hora.', 'When you set an exam, the Schedule warns you if it clashes with a class or another exam at that time.', 'Au moment de placer un examen, l’emploi du temps t’avertit s’il entre en conflit avec un cours ou un autre examen à cette heure.'],
      ['Las Divisas ahora indican cuándo se actualizaron las tasas y, si no hay conexión o la fuente no responde, siguen funcionando con las últimas tasas conocidas marcándolas como desactualizadas.', 'Currencies now show when the rates were updated and, if you are offline or the source is down, keep working with the last known rates, flagged as outdated.', 'Les devises indiquent désormais quand les taux ont été mis à jour et, hors ligne ou si la source ne répond pas, continuent avec les derniers taux connus, signalés comme obsolètes.'],
    ],
  },
  {
    at: '2026-12-26T16:20:00Z',
    title: ['Divisas: nombre y país de cada moneda', 'Currencies: name and country of each', 'Devises : nom et pays de chaque monnaie'],
    items: [
      ['El conversor de divisas ahora muestra el nombre de cada moneda, su país y su bandera (por ejemplo “🇺🇸 USD — dólar estadounidense · Estados Unidos”), en tu idioma, tanto al elegir como en el resultado.', 'The currency converter now shows each currency’s name, country and flag (e.g. “🇺🇸 USD — US Dollar · United States”), in your language, both when choosing and in the result.', 'Le convertisseur de devises affiche désormais le nom de chaque monnaie, son pays et son drapeau (par ex. « 🇺🇸 USD — dollar des États-Unis · États-Unis »), dans ta langue, au choix comme dans le résultat.'],
    ],
  },
  {
    at: '2026-12-26T16:08:00Z',
    title: ['Conversor de divisas', 'Currency converter', 'Convertisseur de devises'],
    items: [
      ['Nueva categoría “Divisas” en el Conversor de Utilidades: convierte entre todas las monedas del mundo con tasas de referencia que se actualizan a diario desde fuentes públicas.', 'New “Currencies” category in the Tools converter: convert between every world currency with reference rates updated daily from public sources.', 'Nouvelle catégorie « Devises » dans le convertisseur des Outils : convertis entre toutes les monnaies du monde avec des taux de référence mis à jour chaque jour depuis des sources publiques.'],
      ['Muestra el cambio como en Google (1 USD = … y a la inversa), con la fecha de actualización y un botón para invertir las monedas.', 'Shows the rate the way Google does (1 USD = … and back again), with the update date and a button to swap the currencies.', 'Affiche le taux comme sur Google (1 USD = … et l’inverse), avec la date de mise à jour et un bouton pour inverser les devises.'],
      ['Incluye un mini-gráfico de los últimos 30 días para ver cómo fluctúa el cambio en las divisas principales.', 'Includes a mini chart of the last 30 days to see how the rate fluctuates for the main currencies.', 'Inclut un mini-graphique des 30 derniers jours pour voir comment le taux fluctue pour les principales devises.'],
    ],
  },
  {
    at: '2026-12-26T06:05:06Z',
    title: ['Convierte un texto en cita', 'Turn a text into a citation', 'Convertis un texte en citation'],
    items: [
      ['En Utilidades → Citas, pega un texto y NexusIA encuentra la cita y los datos de su fuente. Solo usa lo que dice tu texto: no inventa autores ni fechas.', 'In Tools → Citations, paste a text and NexusIA finds the passage and its source details. It only uses what your text says: it makes up no authors or dates.', 'Dans Outils → Citations, colle un texte et NexusIA trouve le passage et les données de sa source. Elle n’utilise que ce que dit ton texte : aucun auteur ni date inventés.'],
      ['Elige APA 7, MLA 9, Chicago o Harvard. La cita corta o en bloque se decide según su longitud, con las cursivas, las comillas y la sangría de cada norma.', 'Choose APA 7, MLA 9, Chicago or Harvard. Short or block quotation is decided by its length, with each style’s italics, quotation marks and indents.', 'Choisis APA 7, MLA 9, Chicago ou Harvard. La citation courte ou en bloc dépend de sa longueur, avec les italiques, les guillemets et les retraits de chaque norme.'],
      ['Al copiar, el formato se conserva en Word o Google Docs.', 'When you copy, the formatting is kept in Word or Google Docs.', 'En copiant, la mise en forme est conservée dans Word ou Google Docs.'],
    ],
  },
  {
    at: '2026-12-26T05:58:00Z',
    title: ['Horario con ciclos y exámenes', 'Schedule with cycles and exams', 'Emploi du temps avec cycles et examens'],
    items: [
      ['El Horario ahora soporta ciclos: cada clase lleva modalidad (virtual/presencial), aula, docente y rango de vigencia (inicio y fin de ciclo), con varios días a la vez y aviso si una franja se solapa.', 'The Schedule now supports cycles: each class carries a modality (online/in person), room, teacher and a validity range (cycle start and end), with several days at once and a warning if a slot overlaps.', 'L’emploi du temps gère désormais les cycles : chaque cours a une modalité (en ligne/présentiel), une salle, un enseignant et une période de validité (début et fin de cycle), avec plusieurs jours à la fois et une alerte en cas de chevauchement.'],
      ['Cuadrícula semanal (L–V o L–D) con color por materia, estado de vigencia (activa, próxima o vencida) y acciones rápidas por bloque: editar, duplicar, eliminar o marcar examen.', 'Weekly grid (Mon–Fri or Mon–Sun) with a colour per subject, validity state (active, upcoming or ended) and quick actions per block: edit, duplicate, delete or mark an exam.', 'Grille hebdomadaire (Lun–Ven ou Lun–Dim) avec une couleur par matière, l’état de validité (actif, à venir ou terminé) et des actions rapides par bloc : modifier, dupliquer, supprimer ou marquer un examen.'],
      ['Registra fechas de examen ligadas a una clase y recibe recordatorios anticipados (7 días, 3 días y 24 h antes) por notificación, además de un aviso visible cuando falten pocos días.', 'Record exam dates tied to a class and get early reminders (7 days, 3 days and 24h before) by notification, plus a visible alert when the exam is only days away.', 'Enregistre les dates d’examen liées à un cours et reçois des rappels anticipés (7 jours, 3 jours et 24 h avant) par notification, plus une alerte visible quand l’examen approche.'],
    ],
  },
  {
    at: '2026-12-26T05:31:00Z',
    title: ['Humanizador de textos', 'Text humanizer', 'Humaniseur de textes'],
    items: [
      ['Nueva pestaña “Humanizar” en Utilidades (y botón junto al corrector): reescribe borradores para que suenen naturales y humanos, sin clichés de IA, manteniendo el rigor, el sentido y las citas APA intactas.', 'New “Humanize” tab in Tools (and a button next to the proofreader): rewrites drafts so they sound natural and human, without AI clichés, keeping the rigor, the meaning and APA citations intact.', 'Nouvel onglet « Humaniser » dans Outils (et un bouton près du correcteur) : réécrit les brouillons pour qu’ils sonnent naturels et humains, sans clichés d’IA, en gardant la rigueur, le sens et les citations APA.'],
      ['Elige el tono: Universitario formal, Ensayo natural o Síntesis clara. Usa NexusIA y respeta tu cupo de 6 h.', 'Pick the tone: Formal academic, Natural essay or Clear synthesis. It uses NexusIA and respects your 6h quota.', 'Choisis le ton : Universitaire formel, Essai naturel ou Synthèse claire. Utilise NexusIA et respecte ton quota de 6 h.'],
    ],
  },
  {
    at: '2026-12-26T05:24:00Z',
    title: ['Generador de citas APA 7 completo', 'Full APA 7 citation generator', 'Générateur de citations APA 7 complet'],
    items: [
      ['En Utilidades, la pestaña Citas ahora cubre 8 tipos de fuente (libro, revista, web, tesis, video, ley, informe y periódico) y arma todos los modos: narrativa, parentética, textual corta y larga, paráfrasis, “como se citó en” y la entrada de referencias con sangría francesa.', 'In Tools, the Citations tab now covers 8 source types (book, journal, web, thesis, video, law, report and newspaper) and builds every mode: narrative, parenthetical, short and block quotes, paraphrase, “as cited in” and the reference-list entry with a hanging indent.', 'Dans Outils, l’onglet Citations couvre désormais 8 types de sources (livre, revue, web, thèse, vidéo, loi, rapport et journal) et génère tous les modes : narratif, parenthétique, citations courte et longue, paraphrase, « cité dans » et l’entrée de références avec retrait.'],
      ['Todo se arma al instante en tu dispositivo (sin gastar cupo de IA), con autocompletado opcional por DOI y botón de copiar en cada cita.', 'Everything is built instantly on your device (without using your AI quota), with optional DOI autofill and a copy button on each citation.', 'Tout est généré instantanément sur ton appareil (sans consommer ton quota d’IA), avec remplissage automatique par DOI et un bouton copier sur chaque citation.'],
    ],
  },
  {
    at: '2026-12-26T03:15:02Z',
    title: ['Preguntas y respuestas en comunidades', 'Questions and answers in communities', 'Questions et réponses dans les communautés'],
    items: [
      ['Cada comunidad tiene una pestaña “Preguntas”: pregunta, vota las respuestas más útiles y filtra las que siguen sin resolver.', 'Every community has a “Questions” tab: ask, vote for the most useful answers and filter the ones still unsolved.', 'Chaque communauté a un onglet « Questions » : demande, vote pour les réponses les plus utiles et filtre celles qui restent sans solution.'],
      ['Quien pregunta o modera puede marcar la solución verificada. Si es tu respuesta, suma a tu Aporte Intelectual.', 'The person asking or a moderator can mark the verified solution. If it is your answer, it adds to your Intellectual contribution.', 'La personne qui demande ou un modérateur peut marquer la solution vérifiée. Si c’est ta réponse, elle compte dans ton Apport intellectuel.'],
      ['El temporizador Pomodoro ya no se reinicia al pausarlo, la tabla periódica está en los 8 idiomas y los errores se explican mejor.', 'Pausing the Pomodoro timer no longer resets it, the periodic table is in all 8 languages, and errors are better explained.', 'Mettre le minuteur Pomodoro en pause ne le réinitialise plus, le tableau périodique est dans les 8 langues et les erreurs sont mieux expliquées.'],
    ],
  },
  {
    at: '2026-12-26T03:00:00Z',
    title: ['Modo sin conexión', 'Offline mode', 'Mode hors ligne'],
    items: [
      ['Nueva sección “Sin conexión”: guarda mazos de tarjetas, notas y guías de estudio en tu dispositivo para repasarlos sin internet.', 'New “Offline” section: save flashcard decks, notes and study guides on your device to review them without internet.', 'Nouvelle section « Hors ligne » : enregistre des paquets de cartes, des notes et des guides d’étude sur ton appareil pour les réviser sans internet.'],
      ['Lo que estudies o edites sin conexión (repasos y notas) se sincroniza solo en cuanto vuelve el internet.', 'Whatever you study or edit offline (reviews and notes) syncs automatically as soon as the internet is back.', 'Ce que tu étudies ou modifies hors ligne (révisions et notes) se synchronise automatiquement dès le retour d’internet.'],
    ],
  },
  {
    at: '2026-12-26T02:55:00Z',
    title: ['Citas, corrector y traductor', 'Citations, proofreader and translator', 'Citations, correcteur et traducteur'],
    items: [
      ['En Utilidades hay tres herramientas nuevas: generador de citas APA 7 / MLA (desde DOI, enlace o datos manuales), corrector académico y traductor a los 8 idiomas.', 'Tools now has three new helpers: an APA 7 / MLA citation generator (from a DOI, link or manual data), an academic proofreader and a translator into the 8 languages.', 'Outils compte trois nouveautés : un générateur de citations APA 7 / MLA (depuis un DOI, un lien ou des données manuelles), un correcteur académique et un traducteur vers les 8 langues.'],
      ['Las citas se arman al instante sin gastar tu cupo de IA; el corrector y el traductor usan NexusIA y respetan tu cupo de 6 h.', 'Citations are built instantly without using your AI quota; the proofreader and translator use NexusIA and respect your 6h quota.', 'Les citations sont générées instantanément sans consommer ton quota d’IA ; le correcteur et le traducteur utilisent NexusIA et respectent ton quota de 6 h.'],
    ],
  },
  {
    at: '2026-12-26T02:39:20Z',
    title: ['Utilidades de estudio (sin conexión)', 'Study tools (offline)', 'Outils d’étude (hors ligne)'],
    items: [
      ['Nueva sección “Utilidades” en el menú con herramientas que funcionan sin conexión: calculadora de promedio ponderado, conversor de unidades y tabla periódica interactiva.', 'New “Tools” section in the menu with utilities that work offline: a weighted-average calculator, a unit converter and an interactive periodic table.', 'Nouvelle section « Outils » dans le menu avec des utilitaires qui fonctionnent hors ligne : calculatrice de moyenne pondérée, convertisseur d’unités et tableau périodique interactif.'],
    ],
  },
  {
    at: '2026-12-26T02:26:16Z',
    title: ['Temporizador Pomodoro', 'Pomodoro timer', 'Minuteur Pomodoro'],
    items: [
      ['Nueva pestaña “Enfoque” en Productividad: un temporizador Pomodoro 25/5 (ajustable) para estudiar por bloques con descansos.', 'New “Focus” tab in Productivity: a 25/5 (adjustable) Pomodoro timer to study in blocks with breaks.', 'Nouvel onglet « Concentration » dans Productivité : un minuteur Pomodoro 25/5 (ajustable) pour étudier par blocs avec des pauses.'],
      ['Cada bloque de enfoque completado suma a tus minutos del día y a tu racha de estudio de Aprender.', 'Every completed focus block adds to your minutes today and to your Learn study streak.', 'Chaque bloc de concentration terminé s’ajoute à tes minutes du jour et à ta série d’étude d’Apprendre.'],
    ],
  },
  {
    at: '2026-12-26T02:19:42Z',
    title: ['Horario y recordatorios de estudio', 'Schedule and study reminders', 'Emploi du temps et rappels d’étude'],
    items: [
      ['En Productividad tienes ahora una pestaña “Horario”: arma tu semana de clases y ve de un vistazo tus próximos exámenes y entregas.', 'Productivity now has a “Schedule” tab: build your weekly classes and see your upcoming exams and deliverables at a glance.', 'Productivité a désormais un onglet « Emploi du temps » : compose ta semaine de cours et vois d’un coup d’œil tes examens et rendus à venir.'],
      ['Activa los recordatorios y te avisamos por notificación antes de un examen (24 h) o una entrega (3 h). Tú decides si los quieres.', 'Turn on reminders and we’ll notify you before an exam (24h) or a deliverable (3h). It’s your choice.', 'Active les rappels et on te préviendra avant un examen (24 h) ou un rendu (3 h). C’est toi qui choisis.'],
    ],
  },
  {
    at: '2026-12-26T02:11:24Z',
    title: ['Cuaderno de notas y tareas', 'Notes and tasks notebook', 'Carnet de notes et de tâches'],
    items: [
      ['Nueva sección “Productividad” en el menú: toma notas en Markdown y lleva tu lista de tareas con prioridad, materia y fecha de entrega.', 'New “Productivity” section in the menu: take Markdown notes and keep your to-do list with priority, subject and due date.', 'Nouvelle section « Productivité » dans le menu : prends des notes en Markdown et gère ta liste de tâches avec priorité, matière et échéance.'],
      ['Vincula una nota a un material de Aprender y, con un toque, conviértela en flashcards o en un resumen con NexusIA. Tus notas son privadas.', 'Link a note to a Learn material and, with one tap, turn it into flashcards or a summary with NexusIA. Your notes are private.', 'Associe une note à un support d’Apprendre et, d’un geste, transforme-la en cartes ou en résumé avec NexusIA. Tes notes sont privées.'],
    ],
  },
  {
    at: '2026-12-26T01:53:45Z',
    title: ['Tu perfil académico y tu aporte', 'Your academic profile and contribution', 'Ton profil académique et ton apport'],
    items: [
      ['Cada perfil tiene ahora una pestaña “Académico” con la universidad e intereses, las guías y barajas compartidas, y tus debates destacados.', 'Every profile now has an “Academic” tab with university and interests, shared guides and decks, and your featured debates.', 'Chaque profil a désormais un onglet « Académique » : université et centres d’intérêt, guides et jeux partagés, et tes débats en vedette.'],
      ['Y un índice de Aporte Intelectual que mide lo que de verdad aportas: cuánto guardan, clonan y encuentran útil los demás, y tu participación en debates. No cuenta los me gusta vacíos.', 'And an Intellectual Contribution index that measures what you really add: how much others save, clone and find useful, and your debate participation. Empty likes don’t count.', 'Et un indice d’Apport intellectuel qui mesure ce que tu apportes vraiment : ce que d’autres enregistrent, clonent et trouvent utile, et ta participation aux débats. Les j’aime vides ne comptent pas.'],
    ],
  },
  {
    at: '2026-12-26T01:28:44Z',
    title: ['Contexto, no censura', 'Context, not censorship', 'Du contexte, pas de censure'],
    items: [
      ['En publicaciones de debate o actualidad aparece una tarjeta “Contexto IA” que puedes abrir: un resumen neutral, posibles sesgos y otras perspectivas. Nunca borra ni esconde la publicación original.', 'On debate or news posts you can open a “AI context” card: a neutral summary, possible biases and other perspectives. It never deletes or hides the original post.', 'Sur les publications de débat ou d’actualité, une carte « Contexte IA » que tu peux ouvrir : un résumé neutre, des biais possibles et d’autres perspectives. Elle ne supprime ni ne masque jamais la publication d’origine.'],
      ['El contexto se genera una vez y queda guardado para todos; es orientativo y puede contener errores.', 'The context is generated once and cached for everyone; it’s a guide and may contain errors.', 'Le contexte est généré une fois puis mis en cache pour tout le monde ; il est indicatif et peut contenir des erreurs.'],
    ],
  },
  {
    at: '2026-12-26T01:15:17Z',
    title: ['Pregúntale a @NexusIA en los hilos', 'Ask @NexusIA right in the thread', 'Demande à @NexusIA dans le fil'],
    items: [
      ['Menciona @NexusIA en los comentarios de una publicación o en grupos y canales para pedir un resumen, detectar falacias o aclarar una duda. Responde según el tema y respeta tu cupo de IA.', 'Mention @NexusIA in a post’s comments or in groups and channels to ask for a summary, spot fallacies or clear something up. It answers per topic and respects your AI quota.', 'Mentionne @NexusIA dans les commentaires d’une publication ou dans les groupes et canaux pour un résumé, repérer des sophismes ou clarifier un point. Il répond selon le sujet et respecte ton quota d’IA.'],
      ['En los chats cifrados de extremo a extremo nunca leemos tus mensajes: ahí tienes un botón para consultar a NexusIA en privado, enviando solo el texto que tú elijas.', 'In end-to-end encrypted chats we never read your messages: there you get a button to consult NexusIA privately, sending only the text you choose.', 'Dans les chats chiffrés de bout en bout, nous ne lisons jamais tes messages : tu y trouves un bouton pour consulter NexusIA en privé, en n’envoyant que le texte de ton choix.'],
    ],
  },
  {
    at: '2026-12-26T00:57:30Z',
    title: ['Elige cómo ver tu inicio', 'Choose how your home feels', 'Choisis ton fil d’accueil'],
    items: [
      ['En “Para ti” añadimos un selector rápido: Todo, Aprender, Debates y Descubrir. Ajusta lo que ves sin esconder nada más.', 'In “For you” we added a quick selector: All, Learn, Debates and Discover. It shapes what you see without hiding anything else.', 'Dans « Pour vous », un sélecteur rapide : Tout, Apprendre, Débats et Découvrir. Il oriente ton fil sans rien masquer.'],
      ['“Aprender” da más peso a temas de estudio y a tu nivel académico; “Debates” resalta las discusiones con argumentos.', '“Learn” gives more weight to study topics and your academic level; “Debates” highlights argument-driven discussions.', '« Apprendre » valorise les sujets d’étude et ton niveau ; « Débats » met en avant les discussions argumentées.'],
    ],
  },
  {
    at: '2026-12-25T21:19:03Z',
    title: ['Mejor en cada pantalla', 'Better on every screen', 'Mieux sur chaque écran'],
    items: [
      ['Afinamos NEXUSFERA para que se vea y funcione bien en teléfono, tablet, laptop y computadora.', 'We tuned NEXUSFERA to look and work well on phone, tablet, laptop and desktop.', 'Nous avons peaufiné NEXUSFERA pour un bon rendu sur téléphone, tablette, portable et ordinateur.'],
      ['En los videos: en computadora y laptop ahora se ven en una tarjeta vertical centrada, y cargamos solo el video que estás viendo para ahorrar tus datos en el teléfono.', 'For videos: on desktop and laptop they now show as a centered vertical card, and we load only the video you’re watching to save your mobile data.', 'Pour les vidéos : sur ordinateur et portable, elles s’affichent dans une carte verticale centrée, et nous ne chargeons que la vidéo en cours pour économiser tes données.'],
    ],
  },
  {
    at: '2026-12-24T23:36:47Z',
    title: ['Notificaciones en tu celular', 'Notifications on your phone', 'Notifications sur ton téléphone'],
    items: [
      ['Te avisamos en el celular cuando recibas un mensaje, un me gusta o un comentario. Un aviso te invita a activarlas con un toque.', 'We alert you on your phone when you get a message, like or comment. A prompt invites you to turn them on in one tap.', 'Nous t’alertons sur ton téléphone pour un message, un j’aime ou un commentaire. Une invitation permet de les activer en un geste.'],
      ['En iPhone, instala primero NEXUSFERA en la pantalla de inicio (Safari → Compartir → Añadir a pantalla de inicio) para recibir los avisos.', 'On iPhone, add NEXUSFERA to your Home Screen first (Safari → Share → Add to Home Screen) to receive alerts.', 'Sur iPhone, ajoute d’abord NEXUSFERA à l’écran d’accueil (Safari → Partager → Sur l’écran d’accueil) pour recevoir les alertes.'],
    ],
  },
  {
    at: '2026-12-24T22:58:44Z',
    title: ['Pequeños ajustes', 'Small refinements', 'Petits ajustements'],
    items: [
      ['Pulimos los comentarios y los avisos: ya no suena dos veces una notificación si tienes la app abierta, y el menú de menciones y la foto se comportan mejor.', 'Polished comments and alerts: a notification no longer sounds twice when the app is open, and the mentions menu and photo behave better.', 'Commentaires et alertes peaufinés : une notification ne sonne plus deux fois quand l’app est ouverte, et le menu de mentions et la photo se comportent mieux.'],
    ],
  },
  {
    at: '2026-12-24T22:51:30Z',
    title: ['Comenta con fotos y menciones', 'Comment with photos and mentions', 'Commente avec photos et mentions'],
    items: [
      ['Ahora puedes adjuntar una foto a tus comentarios y etiquetar a otras personas escribiendo @ con sugerencias automáticas.', 'You can now attach a photo to your comments and mention people by typing @ with live suggestions.', 'Tu peux maintenant joindre une photo à tes commentaires et mentionner des personnes en tapant @ avec des suggestions.'],
    ],
  },
  {
    at: '2026-12-24T22:51:30Z',
    title: ['Avisos que suenan al instante', 'Alerts that sound instantly', 'Des alertes qui sonnent aussitôt'],
    items: [
      ['Cuando te llega una notificación, suena y vibra en tu dispositivo, y si tienes la app abierta la escuchas al momento.', 'When a notification arrives it sounds and vibrates on your device, and if the app is open you hear it right away.', 'Quand une notification arrive, elle sonne et vibre sur ton appareil, et si l’app est ouverte tu l’entends aussitôt.'],
    ],
  },
  {
    at: '2026-12-24T22:39:50Z',
    title: ['Comentarios en tu idioma', 'Comments in your language', 'Commentaires dans ta langue'],
    items: [
      ['Toca Traducir en cualquier comentario y lo verás en el idioma que configuraste; vuelve al original con un toque.', 'Tap Translate on any comment to read it in your chosen language, and switch back to the original in one tap.', 'Touche Traduire sur n’importe quel commentaire pour le lire dans ta langue, et reviens à l’original en un geste.'],
    ],
  },
  {
    at: '2026-12-24T22:39:50Z',
    title: ['Comentarios con más vida', 'Livelier comments', 'Des commentaires plus vivants'],
    items: [
      ['Ahora en los comentarios de videos y publicaciones puedes usar emojis y stickers, dar me gusta y responder, todo desde el mismo lugar.', 'Comments on videos and posts now support emojis and stickers, likes and replies — all from one place.', 'Les commentaires des vidéos et des publications acceptent désormais emojis et stickers, j’aime et réponses — au même endroit.'],
    ],
  },
  {
    at: '2026-12-24T22:11:31Z',
    title: ['Varias cuentas, un toque', 'Several accounts, one tap', 'Plusieurs comptes, un geste'],
    items: [
      ['Ahora puedes tener varias cuentas en el mismo dispositivo y cambiar entre ellas sin cerrar sesión, desde el menú.', 'You can now keep several accounts on one device and switch between them without signing out, from the menu.', 'Tu peux désormais garder plusieurs comptes sur un appareil et passer de l’un à l’autre sans te déconnecter, depuis le menu.'],
    ],
  },
  {
    at: '2026-12-24T22:11:31Z',
    title: ['Notificaciones con sonido', 'Notifications with sound', 'Notifications avec son'],
    items: [
      ['Las notificaciones llegan a tu dispositivo con vibración, y dentro de la app suena un tono agradable que puedes elegir o silenciar en Ajustes.', 'Notifications reach your device with a gentle buzz, and inside the app a pleasant tone plays — pick it or mute it in Settings.', 'Les notifications arrivent sur ton appareil avec une vibration, et dans l’app un son agréable se joue — choisis-le ou coupe-le dans les Réglages.'],
    ],
  },
  {
    at: '2026-12-24T22:11:31Z',
    title: ['Califica la app', 'Rate the app', 'Évalue l’app'],
    items: [
      ['Cuéntanos qué te parece NEXUSFERA con una calificación de estrellas, desde el aviso o desde Ajustes.', 'Tell us what you think of NEXUSFERA with a star rating, from the prompt or from Settings.', 'Dis-nous ce que tu penses de NEXUSFERA avec une note en étoiles, depuis l’invite ou les Réglages.'],
    ],
  },
  {
    at: '2026-12-24T21:42:37Z',
    title: ['Inicio más fluido', 'Smoother start', 'Démarrage plus fluide'],
    items: [
      ['Arreglamos un parpadeo al abrir la pantalla de registro: ahora carga limpia y rápida.', 'Fixed a flicker on the sign-up screen so it loads clean and fast.', "Correction d'un scintillement sur l'écran d'inscription : il se charge net et vite."],
    ],
  },
  {
    at: '2026-12-24T21:30:27Z',
    title: ['Envíanos tu opinión', 'Send us your feedback', 'Envoie-nous ton avis'],
    items: [
      ['Nuevo botón de Comentarios en el menú: reporta un fallo o propón una idea en un toque, durante la beta.', 'New Feedback button in the menu: report a bug or suggest an idea in one tap during the beta.', 'Nouveau bouton Commentaires dans le menu : signale un bug ou propose une idée en un geste pendant la bêta.'],
    ],
  },
  {
    at: '2026-12-24T21:12:11Z',
    title: ['Videos sin fin', 'Endless videos', 'Vidéos sans fin'],
    items: [
      ['El reel de videos ahora carga más a medida que te desplazas, sin tener que tocar nada.', 'The video reel now loads more as you scroll, with nothing to tap.', 'Le fil de vidéos charge désormais la suite au fil du défilement, sans rien toucher.'],
    ],
  },
  {
    at: '2026-12-24T21:07:45Z',
    title: ['Pestañas en Videos', 'Tabs in Videos', 'Onglets dans Vidéos'],
    items: [
      ['La sección Videos ahora tiene pestañas: Para ti, Siguiendo y Descubrir, para elegir qué videos ver.', 'The Videos section now has tabs: For you, Following and Discover, to choose which videos to watch.', 'La section Vidéos a maintenant des onglets : Pour toi, Abonnements et Découvrir, pour choisir les vidéos à regarder.'],
    ],
  },
  {
    at: '2026-12-24T21:00:12Z',
    title: ['Videos aparte y con más alcance', 'Videos on their own, with more reach', 'Les vidéos à part, avec plus de portée'],
    items: [
      ['Ahora hay dos feeds: Inicio muestra las publicaciones y la sección Videos es un feed de videos recomendados (ya no por orden de fecha).', 'There are now two feeds: Home shows posts, and the Videos section is a recommended video feed (no longer just by date).', 'Il y a maintenant deux fils : Accueil montre les publications, et la section Vidéos est un fil de vidéos recommandées (plus seulement par date).'],
      ['Los videos pesan más en las recomendaciones: si el tuyo se ve mucho, llega más lejos y se vuelve viral con más facilidad.', 'Videos count more in recommendations: if yours gets watched, it reaches further and goes viral more easily.', 'Les vidéos comptent davantage dans les recommandations : si la tienne est regardée, elle est diffusée plus loin et devient virale plus facilement.'],
    ],
  },
  {
    at: '2026-12-24T20:49:47Z',
    title: ['Las vistas te ayudan a llegar más lejos', 'Views help you reach further', 'Les vues t’aident à aller plus loin'],
    items: [
      ['Ahora las vistas únicas de una publicación cuentan (con peso suave) para recomendarla: si tu video o publicación se ve mucho, llega a más gente, sin que nadie pueda inflarlo.', 'Unique views on a post now count (with a gentle weight) toward recommending it: the more your video or post is seen, the further it reaches — and it cannot be inflated.', 'Les vues uniques d’une publication comptent désormais (avec un poids léger) pour la recommander : plus ta vidéo ou publication est vue, plus elle est diffusée — sans pouvoir être gonflée.'],
    ],
  },
  {
    at: '2026-12-24T20:41:48Z',
    title: ['Tu país, en tu idioma', 'Your country, in your language', 'Ton pays, dans ta langue'],
    items: [
      ['En los perfiles, el país ahora aparece con su nombre traducido a tu idioma (en los 8 idiomas de la app), en lugar del código.', 'On profiles, the country now shows its name translated into your language (in all 8 app languages), instead of the code.', 'Sur les profils, le pays s’affiche désormais avec son nom traduit dans ta langue (dans les 8 langues de l’app), au lieu du code.'],
    ],
  },
  {
    at: '2026-12-24T19:52:58Z',
    title: ['Más segura, y notas de voz arregladas', 'More secure, voice notes fixed', 'Plus sûre, notes vocales corrigées'],
    items: [
      ['Reforzamos la seguridad del sitio con una política de contenido (CSP) y más protecciones de cabeceras.', 'We hardened the site with a Content Security Policy and stronger header protections.', 'Nous avons renforcé la sécurité du site avec une politique de contenu (CSP) et des en-têtes plus stricts.'],
      ['Y corregimos el permiso del micrófono: las notas de voz ya se graban correctamente.', 'And we fixed the microphone permission: voice notes now record correctly.', 'Et nous avons corrigé l’autorisation du micro : les notes vocales s’enregistrent correctement.'],
    ],
  },
  {
    at: '2026-12-24T19:09:51Z',
    title: ['Vistas en las publicaciones', 'Views on posts', 'Vues sur les publications'],
    items: [
      ['Cada publicación muestra cuántas personas la han visto, con un ícono de ojo 👁️ junto a las demás acciones.', 'Every post shows how many people have seen it, with an eye icon 👁️ beside the other actions.', 'Chaque publication indique combien de personnes l’ont vue, avec une icône œil 👁️ à côté des autres actions.'],
      ['Se cuentan personas distintas (no las veces), y tus propias vistas no suman en tus publicaciones.', 'It counts distinct people (not times), and your own views don’t count on your posts.', 'On compte les personnes distinctes (pas les fois), et tes propres vues ne comptent pas sur tes publications.'],
    ],
  },
  {
    at: '2026-12-24T18:48:59Z',
    title: ['Nexusfera Plus: insignia y marcos', 'Nexusfera Plus: badge and frames', 'Nexusfera Plus : badge et cadres'],
    items: [
      ['Quienes tengan Plus lucen una insignia ⭐ junto a su nombre en toda la app, para que se note.', 'Plus members show a ⭐ badge next to their name across the app, so it stands out.', 'Les membres Plus affichent un badge ⭐ à côté de leur nom partout dans l’app.'],
      ['Marcos de perfil exclusivos y animados (aura dorada y realeza), solo para Plus. Elígelos en Ajustes.', 'Exclusive animated profile frames (golden aura and royal), for Plus only. Pick them in Settings.', 'Cadres de profil exclusifs et animés (aura dorée et royal), réservés à Plus. À choisir dans les Réglages.'],
      ['Y tu perfil muestra “Miembro Plus” para todo el mundo. Nexusfera Plus costará US$3.99 al mes; muy pronto.', 'And your profile shows “Plus member” to everyone. Nexusfera Plus will cost US$3.99/month; coming very soon.', 'Et ton profil affiche « Membre Plus » pour tous. Nexusfera Plus coûtera 3,99 $US/mois ; très bientôt.'],
    ],
  },
  {
    at: '2026-12-24T18:03:48Z',
    title: ['Preparando Nexusfera Plus', 'Nexusfera Plus is coming', 'Nexusfera Plus arrive'],
    items: [
      ['Estamos preparando Nexusfera Plus. En Ajustes puedes ver tu estado; de momento se activa manualmente.', 'We’re preparing Nexusfera Plus. You can see your status in Settings; for now it’s enabled manually.', 'Nous préparons Nexusfera Plus. Vous voyez votre statut dans Réglages ; pour l’instant activé manuellement.'],
      ['Con Plus tendrás más uso de IA en NexusIA y Aprender. Pronto podrás suscribirte.', 'With Plus you get more AI usage in NexusIA and Learn. Subscriptions are coming soon.', 'Avec Plus, plus d’IA dans NexusIA et Apprendre. Les abonnements arrivent bientôt.'],
    ],
  },
  {
    at: '2026-12-24T17:58:33Z',
    title: ['Notas de voz', 'Voice notes', 'Notes vocales'],
    items: [
      ['Graba y envía notas de voz en mensajes y publicaciones con el botón del micrófono.', 'Record and send voice notes in messages and posts with the mic button.', 'Enregistrez et envoyez des notes vocales dans les messages et publications avec le bouton micro.'],
      ['Generamos subtítulos automáticos para que todo el mundo pueda seguirlas.', 'We generate automatic subtitles so everyone can follow along.', 'Nous générons des sous-titres automatiques pour que tout le monde puisse suivre.'],
    ],
  },
  {
    at: '2026-12-24T17:46:40Z',
    title: ['Buscador más inteligente', 'Smarter search', 'Recherche plus intelligente'],
    items: [
      ['La búsqueda de comunidades ahora entiende el significado, no solo las palabras exactas.', 'Community search now understands meaning, not just exact words.', 'La recherche de communautés comprend désormais le sens, pas seulement les mots exacts.'],
      ['Nuevo buscador dentro de tus materiales de estudio en Aprender.', 'New search inside your study materials in Learn.', 'Nouvelle recherche dans vos supports d’étude dans Apprendre.'],
    ],
  },
  {
    at: '2026-12-24T17:34:20Z',
    title: ['Tarjetas de repaso', 'Review flashcards', 'Cartes de révision'],
    items: [
      ['Convierte tus apuntes y PDF en mazos de tarjetas: NexusIA crea las preguntas por ti.', 'Turn your notes and PDFs into decks of cards: NexusIA writes the questions for you.', 'Transformez vos notes et PDF en paquets de cartes : NexusIA rédige les questions.'],
      ['Repasa con repetición espaciada (SM-2): cada tarjeta vuelve justo antes de que la olvides, y sumas una racha de estudio diaria.', 'Review with spaced repetition (SM-2): each card returns just before you forget it, and you build a daily study streak.', 'Révisez en répétition espacée (SM-2) : chaque carte revient juste avant l’oubli, et vous bâtissez une série quotidienne.'],
      ['Comparte tus mazos dentro de tus Comunidades para estudiar en grupo.', 'Share your decks inside your Communities to study together.', 'Partagez vos paquets dans vos Communautés pour réviser en groupe.'],
    ],
  },
  {
    at: '2026-12-24T17:23:18Z',
    title: ['Notificaciones push', 'Push notifications', 'Notifications push'],
    items: [
      ['Actívalas en Ajustes para enterarte de menciones, comentarios y mensajes aunque tengas la app cerrada.', 'Turn them on in Settings to hear about mentions, comments and messages even when the app is closed.', 'Activez-les dans Réglages pour les mentions, commentaires et messages même app fermée.'],
      ['Tú eliges qué avisos recibir, y nunca enviamos el contenido de tus mensajes.', 'You choose which alerts you get, and we never send the content of your messages.', 'Vous choisissez vos alertes, et nous n’envoyons jamais le contenu de vos messages.'],
    ],
  },
  {
    at: '2026-12-24T17:12:33Z',
    title: ['Más rápida y estable', 'Faster and more stable', 'Plus rapide et plus stable'],
    items: [
      ['Las tareas pesadas ahora corren en segundo plano, así la app responde más rápido.', 'Heavy tasks now run in the background, so the app responds faster.', 'Les tâches lourdes s’exécutent en arrière-plan, l’app répond plus vite.'],
      ['Las publicaciones programadas ya avisan a quienes mencionas cuando se publican.', 'Scheduled posts now notify the people you mention when they go live.', 'Les publications programmées préviennent les personnes mentionnées à leur publication.'],
      ['Las noticias se cargan más rápido y la IA tiene topes que evitan sobrecostes.', 'News loads faster and AI has safeguards that prevent overuse.', 'Les actus se chargent plus vite et l’IA a des garde-fous contre les abus.'],
    ],
  },
  {
    at: '2026-12-24T16:08:46Z',
    title: ['Más uso de IA y se renueva cada 6 horas', 'More AI use, renewing every 6 hours', 'Plus d’IA, renouvelée toutes les 6 heures'],
    items: [
      ['Tu cupo de IA ahora se renueva cada 6 horas (antes era diario).', 'Your AI allowance now renews every 6 hours (it used to be daily).', 'Ton quota d’IA se renouvelle désormais toutes les 6 heures (c’était quotidien).'],
      ['NexusIA y Aprender tienen cupos separados: Aprender es mucho más amplio para que puedas estudiar sin quedarte sin consultas.', 'NexusIA and Learn have separate allowances: Learn is much larger so you can study without running out.', 'NexusIA et Apprendre ont des quotas séparés : Apprendre est bien plus large pour étudier sans manquer de requêtes.'],
    ],
  },
  {
    at: '2026-12-24T04:37:37Z',
    title: ['Historias', 'Stories', 'Stories'],
    items: [
      ['Sube historias (foto o video) que duran 24 horas; tu foto de perfil se resalta con un anillo de colores cuando tienes una, como en TikTok e Instagram.', 'Share stories (photo or video) that last 24 hours; your profile photo gets a colorful ring when you have one, like on TikTok and Instagram.', 'Publie des stories (photo ou vidéo) qui durent 24 h ; ta photo de profil s’entoure d’un anneau coloré quand tu en as une, comme sur TikTok et Instagram.'],
      ['Elige quién la ve: público, seguidores, mejores amigos o personas que tú selecciones.', 'Choose who sees it: public, followers, best friends, or people you pick.', 'Choisis qui la voit : public, abonnés, meilleurs amis ou personnes que tu choisis.'],
      ['Mira cuántas personas vieron tu historia y quiénes fueron.', 'See how many people viewed your story and who they were.', 'Vois combien de personnes ont vu ta story et qui elles sont.'],
    ],
  },
  {
    at: '2026-12-24T06:11:34Z',
    title: ['Programa tus publicaciones', 'Schedule your posts', 'Programme tes publications'],
    items: [
      ['Al publicar, toca el reloj 🗓️ para elegir fecha y hora. La publicación queda privada hasta ese momento y luego aparece sola para todos.', 'When posting, tap the clock 🗓️ to pick a date and time. The post stays private until then, and appears for everyone on its own.', 'En publiant, touche l’horloge 🗓️ pour choisir la date et l’heure. La publication reste privée jusque-là, puis apparaît pour tout le monde.'],
    ],
  },
  {
    at: '2026-12-24T06:04:34Z',
    title: ['Descubre personas', 'Discover people', 'Découvre des personnes'],
    items: [
      ['En Buscar → Personas ahora te sugerimos a quién seguir según tus intereses en común, sin repetir a quienes ya sigues.', 'In Search → People we now suggest who to follow based on your shared interests, without repeating people you already follow.', 'Dans Recherche → Personnes, nous te suggérons désormais qui suivre selon vos intérêts communs, sans répéter ceux que tu suis déjà.'],
    ],
  },
  {
    at: '2026-12-24T06:01:20Z',
    title: ['Emojis y stickers', 'Emojis and stickers', 'Émojis et autocollants'],
    items: [
      ['Ahora puedes enviar emojis y stickers en los comentarios y en los chats privados, y crear tus propios stickers desde una imagen.', 'You can now send emojis and stickers in comments and private chats, and create your own stickers from an image.', 'Tu peux maintenant envoyer des émojis et des autocollants dans les commentaires et les chats privés, et créer tes propres autocollants à partir d’une image.'],
      ['Da me gusta y edita comentarios, además de responder y mencionar como ya podías.', 'Like and edit comments, on top of replying and mentioning as before.', 'Aime et modifie les commentaires, en plus de répondre et de mentionner comme avant.'],
    ],
  },
  {
    at: '2026-12-24T05:37:11Z',
    title: ['Edita tus publicaciones', 'Edit your posts', 'Modifie tes publications'],
    items: [
      ['Ahora puedes editar el texto de tus publicaciones desde el menú (···) → Editar. Queda una marca de "editado".', 'You can now edit the text of your posts from the (···) menu → Edit. An "edited" mark is shown.', 'Tu peux maintenant modifier le texte de tes publications depuis le menu (···) → Modifier. Une mention « modifié » apparaît.'],
    ],
  },
  {
    at: '2026-12-24T05:12:37Z',
    title: ['Guía de estudio con tus apuntes y NexusIA', 'Study guide from your notes with NexusIA', 'Guide d’étude avec tes notes et NexusIA'],
    items: [
      ['Sube apuntes, PDF, diapositivas o documentos y NEXUSFERA te arma una guía de estudio ordenada, fiel a tu material.', 'Upload notes, a PDF, slides or documents and NEXUSFERA builds you an ordered study guide, faithful to your material.', 'Téléverse des notes, un PDF, des diapositives ou des documents et NEXUSFERA te crée un guide d’étude ordonné, fidèle à ton contenu.'],
      ['Lo explicado se basa solo en tu material para que sea verídico; NexusIA añade ejemplos y ayudas de memoria claramente marcados como complemento, sin contradecir tus apuntes.', 'Explanations rely only on your material so they stay accurate; NexusIA adds examples and memory aids clearly marked as a complement, without contradicting your notes.', 'Les explications s’appuient uniquement sur ton contenu pour rester exactes ; NexusIA ajoute exemples et aides mémoire clairement signalés comme complément, sans contredire tes notes.'],
      ['Puedes crear también un test del mismo material para reforzar lo estudiado.', 'You can also create a test from the same material to reinforce what you studied.', 'Tu peux aussi créer un test à partir du même contenu pour consolider ce que tu as étudié.'],
    ],
  },
  {
    at: '2026-12-25T00:00:00',
    after: '2026-12-25',
    gift: 'xmas2026',
    title: ['🎄 Sorpresa de Navidad', '🎄 Christmas surprise', '🎄 Surprise de Noël'],
    items: [
      ['¡Feliz Navidad! Toca esta novedad para recibir tu regalo: un marco y un fondo navideños para tu perfil, y la insignia “Navidad 2026”.', 'Merry Christmas! Tap this update to claim your gift: a Christmas frame and background for your profile, and the “Christmas 2026” badge.', 'Joyeux Noël ! Touche cette nouveauté pour recevoir ton cadeau : un cadre et un fond de Noël pour ton profil, et le badge « Noël 2026 ».'],
      ['Al abrir la app hoy también verás un saludo especial con nieve, un mensaje personalizado y una tarjeta para compartir.', 'Opening the app today also shows a special greeting with snow, a personalized message, and a card to share.', 'En ouvrant l’app aujourd’hui, tu verras aussi un message spécial avec de la neige, un texte personnalisé et une carte à partager.'],
    ],
  },
  {
    at: '2026-12-24T03:59:16Z',
    title: ['Fondo de perfil y quién está en línea', 'Profile background and who is online', 'Fond de profil et qui est en ligne'],
    items: [
      ['Pon una imagen de fondo en tu perfil. Si no eliges ninguna, se muestra un diseño propio de NEXUSFERA para que siempre luzca bien.', 'Set a background image on your profile. With none, a built-in NEXUSFERA design is shown so it always looks finished.', 'Mets une image de fond sur ton profil. Sans image, un design NEXUSFERA intégré s’affiche pour un rendu toujours soigné.'],
      ['Ahora se ve quién está conectado: un punto verde en el avatar y un aviso de “en línea”, respetando tu ajuste de presencia.', 'You can now see who is online: a green dot on the avatar and an “online” note, respecting your presence setting.', 'On voit maintenant qui est en ligne : un point vert sur l’avatar et une mention « en ligne », selon ton réglage de présence.'],
    ],
  },
  {
    at: '2026-12-24T03:20:14Z',
    title: ['Edición de Navidad: marcos de perfil y tu región', 'Christmas edition: profile frames and your region', 'Édition de Noël : cadres de profil et ta région'],
    items: [
      ['Los primeros marcos para el perfil, con tema navideño (Navidad, dorado, nieve, pino). Elígelo en Ajustes y aparecerá alrededor de tu foto en toda la app.', 'The first profile frames, Christmas-themed (Christmas, gold, snow, evergreen). Pick one in Settings and it appears around your photo everywhere.', 'Les premiers cadres de profil, sur le thème de Noël (Noël, doré, neige, sapin). Choisis-le dans les Réglages ; il entoure ta photo partout.'],
      ['Ahora eliges tu región, para que las fechas y horas se muestren en tu zona.', 'You now choose your region, so dates and times show in your own zone.', 'Tu choisis maintenant ta région, pour afficher dates et heures dans ton fuseau.'],
      ['Un saludo especial de Navidad aparecerá el 25 de diciembre.', 'A special Christmas greeting will appear on 25 December.', 'Un message spécial de Noël apparaîtra le 25 décembre.'],
    ],
  },
  {
    at: '2026-12-24T02:50:37Z',
    title: ['Estudia a tu manera y cambia de idioma sin errores', 'Study your way, and switch language without errors', 'Étudie à ta façon et change de langue sans erreur'],
    items: [
      ['Al subir un documento, apuntes o diapositivas, ahora eliges cómo estudiarlos: solo los puntos clave, o los puntos clave con su explicación, y si quieres además un test.', 'When you upload a document, notes or slides, you now choose how to study: just the key points, or the key points with an explanation — and whether to also get a test.', 'En important un document, des notes ou des diapositives, tu choisis comment étudier : seulement les points clés, ou les points clés avec explication — et si tu veux aussi un test.'],
      ['Corregido: cambiar el idioma a portugués, italiano, alemán, ruso o árabe ya no da un error al guardar.', 'Fixed: switching the language to Portuguese, Italian, German, Russian or Arabic no longer fails when saving.', 'Corrigé : passer en portugais, italien, allemand, russe ou arabe ne provoque plus d’erreur à l’enregistrement.'],
    ],
  },
  {
    at: '2026-12-24T02:40:09Z',
    title: ['Tú decides quién ve tu perfil', 'You decide who sees your profile', 'Tu décides qui voit ton profil'],
    items: [
      ['Cuentas privadas: si la activas en Ajustes, solo tus seguidores aprobados ven lo que publicas y tú aceptas quién te sigue.', 'Private accounts: turn it on in Settings and only your approved followers see your posts — you approve who follows you.', 'Comptes privés : active-le dans Réglages et seuls tes abonnés approuvés voient tes publications — tu valides qui te suit.'],
      ['Elige si tu lista de seguidores y de seguidos es pública o solo para ti.', 'Choose whether your followers and following lists are public or just for you.', 'Choisis si tes listes d’abonnés et d’abonnements sont publiques ou réservées à toi.'],
      ['Mejores amigos: arma tu lista en Ajustes y, al publicar, elige entre Todos o solo tus mejores amigos.', 'Best friends: build your list in Settings and, when posting, choose Everyone or just your best friends.', 'Meilleurs amis : crée ta liste dans Réglages et, en publiant, choisis Tout le monde ou seulement tes meilleurs amis.'],
    ],
  },
  {
    at: '2026-12-24T02:21:50Z',
    title: ['Instala NEXUSFERA y sube archivos más grandes', 'Install NEXUSFERA and upload bigger files', 'Installe NEXUSFERA et importe des fichiers plus grands'],
    items: [
      ['Arriba verás un acceso para descargar NEXUSFERA como app; se abre en su propia ventana, con su icono, y funciona como cualquier aplicación.', 'A shortcut at the top lets you install NEXUSFERA as an app; it opens in its own window, with its own icon, like any app.', 'Un raccourci en haut te permet d’installer NEXUSFERA comme une app ; elle s’ouvre dans sa propre fenêtre, avec son icône.'],
      ['En Aprender ahora puedes subir archivos de hasta 50 MB (antes 10 MB).', 'In Learn you can now upload files up to 50 MB (previously 10 MB).', 'Dans Apprendre, tu peux maintenant importer des fichiers jusqu’à 50 Mo (au lieu de 10 Mo).'],
    ],
  },
  {
    at: '2026-12-24T02:12:46Z',
    title: ['Estudia desde tus diapositivas', 'Study from your slides', 'Révise à partir de tes diapositives'],
    items: [
      ['En Aprender ya puedes subir diapositivas de PowerPoint (.pptx), además de documentos de Word (.docx) y OpenDocument (.odp/.odt), no solo PDF o apuntes.', 'In Learn you can now upload PowerPoint slides (.pptx), as well as Word (.docx) and OpenDocument (.odp/.odt) files, not just PDFs or notes.', 'Dans Apprendre, tu peux maintenant importer des diapositives PowerPoint (.pptx), ainsi que des fichiers Word (.docx) et OpenDocument (.odp/.odt), pas seulement des PDF ou des notes.'],
      ['Nexus lee el texto de tus diapositivas y crea ejercicios para que estudies con ellas.', 'Nexus reads the text from your slides and builds exercises so you can study from them.', 'Nexus lit le texte de tes diapositives et crée des exercices pour réviser avec.'],
    ],
  },
  {
    at: '2026-12-24T02:06:27Z',
    title: ['Mira quién sigue a quién', 'See who follows who', 'Vois qui suit qui'],
    items: [
      ['Toca “seguidores” o “seguidos” en cualquier perfil para ver la lista de personas, con su insignia, y seguir o dejar de seguir desde ahí.', 'Tap “followers” or “following” on any profile to see the list of people, with their badge, and follow or unfollow right there.', 'Touche « abonnés » ou « abonnements » sur un profil pour voir la liste, avec les badges, et suivre ou ne plus suivre directement.'],
    ],
  },
  {
    at: '2026-12-24T01:37:51Z',
    title: ['Cinco idiomas nuevos en la interfaz', 'Five new interface languages', 'Cinq nouvelles langues d’interface'],
    items: [
      ['NEXUSFERA ya habla portugués, italiano, alemán, ruso y árabe, además de español, inglés y francés.', 'NEXUSFERA now speaks Portuguese, Italian, German, Russian and Arabic, on top of Spanish, English and French.', 'NEXUSFERA parle désormais portugais, italien, allemand, russe et arabe, en plus de l’espagnol, l’anglais et le français.'],
      ['El árabe se muestra de derecha a izquierda en toda la app. Elige tu idioma al crear la cuenta o en Ajustes.', 'Arabic displays right-to-left throughout the app. Pick your language when signing up or in Settings.', 'L’arabe s’affiche de droite à gauche dans toute l’app. Choisissez votre langue à l’inscription ou dans Réglages.'],
    ],
  },
  {
    at: '2026-12-24T01:04:01Z',
    title: ['Noticias por región y muchos más países', 'News by region and many more countries', 'Actualités par région et beaucoup plus de pays'],
    items: [
      ['Nuevo selector “Regiones” en Noticias: Hispanoamérica, Norteamérica, Europa, África, Asia y Oceanía.', 'New “Regions” picker in News: Hispanic America, North America, Europe, Africa, Asia and Oceania.', 'Nouveau sélecteur « Régions » dans Actualités : Amérique hispanique, du Nord, Europe, Afrique, Asie et Océanie.'],
      ['Muchos más medios nacionales: Perú, Chile, Guatemala, R. Dominicana, Bolivia, Uruguay, Alemania, Italia, Países Bajos, Irlanda, Nigeria, Kenia, India, Japón, Australia, N. Zelanda, EE. UU. y Canadá.', 'Many more national outlets across the Americas, Europe, Africa, Asia and Oceania.', 'Beaucoup plus de médias nationaux sur les Amériques, l’Europe, l’Afrique, l’Asie et l’Océanie.'],
    ],
  },
  {
    at: '2026-12-24T00:34:43Z',
    title: ['Noticias de tu país y temas para estudiantes', 'News from your country and student topics', 'Actualités de ton pays et thèmes étudiants'],
    items: [
      ['Nueva pestaña “Nacional” en Noticias: titulares de medios de tu propio país.', 'New “National” tab in News: headlines from your own country’s outlets.', 'Nouvel onglet « National » dans Actualités : les titres des médias de ton pays.'],
      ['Nuevos temas para estudiantes: Escuela, Bachillerato y Universidad, para publicar y filtrar lo tuyo.', 'New student topics: School, High school and University, to post and filter what’s yours.', 'Nouveaux thèmes étudiants : École, Lycée et Université, pour publier et filtrer.'],
      ['Al crear tu cuenta eliges tu país; así personalizamos tus noticias y tu experiencia.', 'When you sign up you choose your country, so we can tailor your news and experience.', 'À l’inscription tu choisis ton pays, pour personnaliser tes actualités et ton expérience.'],
      ['¿Olvidaste tu contraseña? Ahora puedes recuperarla: te enviamos un código a tu correo para crear una nueva.', 'Forgot your password? You can now reset it: we email you a code to set a new one.', 'Mot de passe oublié ? Tu peux le réinitialiser : nous t’envoyons un code par e-mail.'],
    ],
  },
  {
    at: '2026-12-23T23:46:21Z',
    title: ['Nexus IA renovada, Aprender y más seguridad', 'Nexus AI revamped, Learn and more security', 'Nexus IA renouvelée, Apprendre et plus de sécurité'],
    items: [
      ['Nexus IA ahora responde bien hasta las preguntas más complejas, y si un modelo falla, cambia solo a otro.', 'Nexus AI now answers even the most complex questions, and switches model on its own if one fails.', 'Nexus IA répond désormais même aux questions complexes, et change de modèle tout seul en cas d’échec.'],
      ['Nuevos especialistas en Nexus: Salud, Derecho, Relaciones Internacionales y Economía.', 'New Nexus specialists: Health, Law, International Relations and Economics.', 'Nouveaux spécialistes Nexus : Santé, Droit, Relations internationales et Économie.'],
      ['En Aprender puedes subir tus apuntes o PDF y estudiar con ejercicios hechos a partir de ellos.', 'In Learn you can upload your notes or PDFs and study with exercises made from them.', 'Dans Apprendre, importez vos notes ou PDF et révisez avec des exercices tirés de ceux-ci.'],
      ['Tu perfil ahora incluye ocupación y, si eres estudiante, tu universidad.', 'Your profile now includes occupation and, for students, your university.', 'Votre profil inclut désormais la profession et, pour les étudiants, l’université.'],
      ['Más temas en Aprender y Noticias, incluida política e internacional.', 'More topics in Learn and News, including politics and world affairs.', 'Plus de thèmes dans Apprendre et Actualités, dont la politique et l’international.'],
      ['Seguridad de datos reforzada: enlaces más seguros y protección extra del navegador.', 'Hardened data security: safer links and extra browser protection.', 'Sécurité des données renforcée : liens plus sûrs et protection navigateur supplémentaire.'],
    ],
  },
  {
    at: '2026-12-23T03:40:04Z',
    title: ['Seguridad y novedades', 'Security and what’s new', 'Sécurité et nouveautés'],
    items: [
      ['Esta sección de Novedades: cada mejora de NEXUSFERA se muestra aquí.', 'This What’s new section: every NEXUSFERA improvement shows up here.', 'Cette section Nouveautés : chaque amélioration de NEXUSFERA y apparaît.'],
      ['Botón de parada de emergencia para Nexus y más protección frente a abusos.', 'Emergency stop for Nexus and stronger protection against abuse.', 'Arrêt d’urgence pour Nexus et meilleure protection contre les abus.'],
      ['Más proveedores de IA gratuitos y respuestas con «Continuar» y «Regenerar».', 'More free AI providers, plus “Continue” and “Regenerate” on answers.', 'Plus de fournisseurs d’IA gratuits, et « Continuer » / « Régénérer ».'],
    ],
  },
  {
    at: '2026-12-23T03:40:04Z',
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
export const latestUpdate = CHANGELOG[0]?.at ?? '';

/** An update's publication moment on the reader's clock, as sortable `YYYY-MM-DDTHH:mm:ss`. */
export function localAt(at: string, tz?: string) {
  if (!at.endsWith('Z')) return at;
  const f = (timeZone?: string) => new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' }).format(new Date(at)).replace(' ', 'T');
  try { return f(tz || undefined); } catch { return f(); }
}
/** Date and time of an update, written in the reader's language and time zone. */
export const publishedAt = (at: string, locale: string, tz?: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${localAt(at, tz)}Z`));
