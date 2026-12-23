// Academic subjects for the Learn section, grouped by area.
// Covers secondary school (bachillerato) and university careers offered in El Salvador
// (UES, UCA, UGB, UNIVO, IEPROES, Universidad Andrés Bello, UMA, Universidad Francisco Gavidia and others).
// Labels are in Spanish, the audience's language; the AI still writes each exercise in the reader's own language.
// The chosen value is stored as the quiz "subject" and drives progress tracking, so any label works as free text too.
export type AcademicGroup = { group: string; items: string[] };

export const ACADEMIC: AcademicGroup[] = [
  {
    group: 'Bachillerato y educación media',
    items: ['Matemática', 'Lenguaje y Literatura', 'Estudios Sociales y Cívica', 'Ciencias Naturales', 'Biología', 'Física', 'Química', 'Inglés', 'Informática', 'Contabilidad', 'Educación Física', 'Seminario'],
  },
  {
    group: 'Derecho y ciencias jurídicas',
    items: ['Derecho (Ciencias Jurídicas)', 'Derecho constitucional', 'Derecho penal', 'Derecho civil', 'Derecho mercantil', 'Derecho laboral', 'Derecho administrativo', 'Derecho internacional', 'Derechos humanos', 'Teoría del Estado', 'Derecho procesal'],
  },
  {
    group: 'Relaciones internacionales y ciencia política',
    items: ['Relaciones internacionales', 'Ciencia política', 'Diplomacia y protocolo', 'Geopolítica', 'Organismos internacionales', 'Comercio internacional', 'Cooperación al desarrollo', 'Política exterior'],
  },
  {
    group: 'Salud',
    items: ['Medicina', 'Enfermería', 'Odontología', 'Fisioterapia', 'Nutrición', 'Química y Farmacia', 'Laboratorio clínico', 'Anatomía', 'Fisiología', 'Salud pública', 'Epidemiología', 'Psicología'],
  },
  {
    group: 'Ingeniería y tecnología',
    items: ['Ingeniería civil', 'Ingeniería industrial', 'Ingeniería en sistemas', 'Ingeniería eléctrica', 'Ingeniería mecánica', 'Ingeniería química', 'Ingeniería agronómica', 'Arquitectura', 'Programación', 'Redes y telecomunicaciones', 'Cálculo', 'Física aplicada'],
  },
  {
    group: 'Economía y negocios',
    items: ['Administración de empresas', 'Contaduría pública', 'Economía', 'Mercadeo (Marketing)', 'Finanzas', 'Banca', 'Recursos humanos', 'Emprendimiento', 'Estadística', 'Auditoría'],
  },
  {
    group: 'Educación y humanidades',
    items: ['Ciencias de la educación', 'Pedagogía', 'Profesorado', 'Letras y Literatura', 'Filosofía', 'Historia', 'Teología', 'Lingüística', 'Idiomas (inglés)', 'Idiomas (francés)'],
  },
  {
    group: 'Ciencias sociales y comunicación',
    items: ['Comunicaciones', 'Periodismo', 'Sociología', 'Antropología', 'Trabajo social', 'Publicidad', 'Diseño gráfico', 'Relaciones públicas'],
  },
  {
    group: 'Ciencias naturales y exactas',
    items: ['Matemáticas', 'Física', 'Química', 'Biología', 'Geología', 'Ciencias ambientales', 'Astronomía', 'Estadística aplicada'],
  },
  {
    group: 'Arte, diseño y turismo',
    items: ['Artes plásticas', 'Música', 'Diseño de interiores', 'Diseño industrial', 'Turismo', 'Gastronomía', 'Hotelería'],
  },
];

// Universities a student can pick in their profile. El Salvador first; "Otra universidad" covers the rest.
export const UNIVERSITIES: string[] = [
  'Universidad de El Salvador (UES)',
  'Universidad Centroamericana José Simeón Cañas (UCA)',
  'Universidad Gerardo Barrios (UGB)',
  'Universidad de Oriente (UNIVO)',
  'Instituto Especializado de Profesionales de la Salud (IEPROES)',
  'Universidad Dr. Andrés Bello',
  'Universidad Modular Abierta (UMA)',
  'Universidad Francisco Gavidia (UFG)',
  'Universidad Tecnológica de El Salvador (UTEC)',
  'Universidad Don Bosco (UDB)',
  'Universidad Evangélica de El Salvador (UEES)',
  'Universidad Católica de El Salvador (UNICAES)',
  'Universidad Pedagógica de El Salvador (UPES)',
  'Universidad Luterana Salvadoreña (ULS)',
  'Universidad Salvadoreña Alberto Masferrer (USAM)',
  'Escuela Superior de Economía y Negocios (ESEN)',
  'Instituto Tecnológico Centroamericano (ITCA-FEPADE)',
  'Otra universidad',
];
