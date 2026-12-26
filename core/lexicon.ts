import type { AgentId } from '@nexusfera/agents/registry';

export const TOPICS = ['general', 'math', 'science', 'technology', 'health', 'history', 'philosophy', 'literature', 'languages', 'religion', 'economics', 'politics', 'arts', 'entertainment', 'sports', 'school', 'highschool', 'university'] as const;
export type Topic = (typeof TOPICS)[number];
export const LEARNING_TOPICS: Topic[] = ['math', 'science', 'technology', 'health', 'history', 'philosophy', 'literature', 'languages', 'economics'];
/** Topics where posts tend to be arguments and discussion, used by the "Debates" feed focus. */
export const DEBATE_TOPICS: Topic[] = ['philosophy', 'politics', 'economics', 'religion', 'history'];
/** Academic-level topics, boosted (with LEARNING_TOPICS) by the "Aprender" feed focus. */
export const ACADEMIC_TOPICS: Topic[] = ['school', 'highschool', 'university'];

// Word stems in Spanish, English and French, without accents. A stem matches from the start of a word.
const STEMS: Record<Exclude<Topic, 'general'>, string> = {
  math: 'matemat math ecuacion equation algebra calculo calculus geometr derivad derivative integral teorema theorem estadistic statistic probabilidad probabilit trigonom fraccion fraction logaritm logarithm',
  science: 'fisic physic physique quimic chemis chimi biolog ciencia scien celula cell cuantic quantum quantique energia energy atomo atom molecul evolucion evolution planeta planet astronom gravedad gravity gravite genetic universo universe nasa espacial space experimento',
  technology: 'tecnolog technolog programa software codigo code python javascript inteligencia_artificial artificial algoritm algorithm ordenador computador computer internet robot app ingenieri engineer ingenieur ciberseguridad cybersecur',
  health: 'salud health sante medicin medical nutricion nutrition vacuna vaccine enfermedad disease maladie hospital psicolog psycholog',
  history: 'histori history histoire guerra war guerre imperio empire revolucion revolution siglo century siecle antigu ancient medieval colonial',
  philosophy: 'filosof philosoph etica ethic ethique moral epistemolog metafisic metaphys kant platon plato aristotel nietzsche existencial existential estoic stoic',
  literature: 'literatur novela novel roman poema poem poesi poetry escritor writer ecrivain libro book livre cuento cervantes shakespeare garcia_marquez',
  languages: 'idioma language langue gramatic grammar grammaire vocabular verbo verb dialect linguist pronuncia',
  religion: 'religi teolog theolog biblia bible coran quran iglesia church eglise islam cristian christian budis buddh dios god dieu fe judai',
  economics: 'economi inflacion inflation mercado market marche finanz financ empleo employment impuesto tax negocio business comercio trade banco bank derecho_mercantil',
  politics: 'politic politique gobierno government gouvernement eleccion election democra ley law parlament parliament diplomac presidente president derechos_humanos onu geopolit constitucion constitution',
  arts: 'arte art pintura painting peinture musica music musique diseno design fotograf photograph escultura sculpture arquitect architect',
  entertainment: 'pelicula movie film cine cinema serie videojuego videogame game actor concierto concert humor',
  sports: 'deporte sport futbol football soccer baloncesto basketball tenis tennis atlet athlet olimpi olympi maraton marathon',
  school: 'escuela school ecole colegio kinder parvularia primaria secundaria maestra maestro alumno aula recreo uniforme_escolar centro_educativo educacion_basica nino_de_escuela',
  highschool: 'bachillerato bachiller highschool high_school lycee preparatoria prepa instituto educacion_media selectividad graduacion colegial',
  university: 'universidad university universite facultad campus carrera_universitaria tesis catedra universitario licenciatura posgrado postgrado maestria doctorado beca estudiante_universitario',
};
const table = Object.entries(STEMS).map(([t, s]) => [t as Topic, s.split(' ').map((x) => x.replace(/_/g, ' '))] as const);
const plain = (s: string) => ' ' + s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
// Short stems must match a whole word, or "fe" would match "festival".
const count = (text: string, stems: string[]) => stems.reduce((n, s) => n + (text.split(s.length <= 4 ? ` ${s} ` : ` ${s}`).length - 1), 0);

export function topicScores(text: string) {
  const t = plain(text);
  return table.map(([topic, stems]) => ({ topic, n: count(t, stems) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
}
export const detectTopic = (text: string): Topic => topicScores(text)[0]?.topic ?? 'general';

const LANG: Record<string, string> = {
  es: ' el la los las de que y en un una es por con para como pero mas muy esta este se no su al del lo ',
  en: ' the of and to in is it for on that this with as are be was have not you we they from but what how ',
  fr: ' le la les des et est une dans pour qui que sur au ne pas ce il elle avec plus nous vous je sont du ',
};
export function detectLang(text: string): 'es' | 'en' | 'fr' | 'und' {
  const words = text.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  const s = Object.entries(LANG).map(([l, set]) => [l, words.filter((w) => set.includes(` ${w} `)).length] as const).sort((a, b) => b[1] - a[1]);
  if (!s[0][1] || s[0][1] === s[1][1]) return /[ñ¿¡]/.test(text) ? 'es' : 'und';
  return s[0][0] as any;
}

const INTENT: Record<Exclude<AgentId, 'stem' | 'humanities' | 'web'>, string> = {
  health: 'salud health sante medic medecin enferm disease maladie anatom fisiolog physiolog symptom sintoma diagnost tratamiento treatment farmac pharma nutricion nutrition psicolog psycholog mental vacuna vaccine hospital clinic virus bacteria cancer diabetes',
  law: 'derecho law legal legis ley loi juridic constituci penal civil mercantil laboral contrato contract tribunal court demanda delito crimen justicia abogad lawyer avocat jurispruden codigo_penal norma_juridic',
  intl: 'relaciones_internacionales international relaciones_exteriores geopolit diploma tratado treaty onu otan soberan sovereign politica_exterior foreign_policy naciones_unidas estados_miembros alianza conflicto_internacional guerra_fria embajad',
  business: 'economi economic negocio business empresa entreprise finanz financ contab account marketing mercadotecnia administracion management emprend entrepreneur inflacion inflation mercado market inversion investment comercio trade pib gdp',
  debate: 'debat argument falaci fallac sophism critic pros contras contra postura perspectiv perspective punto_de_vista refut a_favor en_contra deberia should devrait',
  news: 'noticia news actualite actualidad titular headline hoy today aujourd ultimas latest recent',
  creative: 'escribe write ecris redact guion script cuento story eslogan slogan creativ caption publicacion_para inventa imagine brainstorm',
  translation: 'traduc translat traduis como_se_dice how_do_you_say comment_dit',
};
const STEM: Topic[] = ['math', 'science', 'technology'];
const HUM: Topic[] = ['history', 'philosophy', 'literature', 'languages', 'religion', 'arts'];
/** Topics that now have their own specialist instead of folding into stem/humanities. */
const TOPIC_AGENT: Partial<Record<Topic, AgentId>> = { health: 'health', economics: 'business', politics: 'intl' };
/** Instant routing signal; the orchestrator asks a model only when this is not clear. */
export function agentScores(text: string): Partial<Record<AgentId, number>> {
  const t = plain(text), out: Partial<Record<AgentId, number>> = {};
  for (const [a, stems] of Object.entries(INTENT)) {
    const n = count(t, stems.split(' ').map((x) => x.replace(/_/g, ' ')));
    if (n) out[a as AgentId] = n * 1.5;
  }
  for (const { topic, n } of topicScores(text)) {
    if (STEM.includes(topic)) out.stem = (out.stem ?? 0) + n;
    if (HUM.includes(topic)) out.humanities = (out.humanities ?? 0) + n;
    const a = TOPIC_AGENT[topic];
    if (a) out[a] = (out[a] ?? 0) + n;
  }
  if (/\d\s*[-+*/^=×÷]\s*[\dx(]|\b[xy]\s*[\^²=]/.test(text)) out.stem = (out.stem ?? 0) + 2;
  return out;
}
