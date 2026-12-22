import Link from 'next/link';
import { visitorLocale } from '@/lib/session';
import { Mark } from '@/components/ui';
// Working draft that describes what the software really does. A lawyer must review it before a public launch.
const D = {
  es: ['Condiciones y privacidad', 'Borrador de diciembre de 2026, pendiente de revisión legal.', [
    ['Quién puede usar NEXUSFERA', 'Personas de 13 años o más. En algunos países la edad mínima para consentir es mayor y hace falta permiso de tus padres o tutores.'],
    ['Lo que publicas', 'Es tuyo. Nos permites guardarlo y mostrarlo a quien corresponda según dónde lo publiques. Puedes borrarlo cuando quieras.'],
    ['Lo que no se permite', 'Explotación o captación de menores, amenazas, acoso, suplantación, engaños y contenido sexual sin consentimiento. Hablar de política, religión o ciencia, o discrepar, no infringe estas normas.'],
    ['Datos que guardamos', 'Correo, fecha de nacimiento, perfil, publicaciones, mensajes, reacciones y el tiempo que dedicas a cada publicación, que solo sirve para ordenar tus recomendaciones. Puedes desactivar la personalización. No vendemos tus datos.'],
    ['Inteligencia artificial', 'Cuando preguntas a Nexus, pides una traducción o generas ejercicios, ese texto se envía al proveedor de IA que haya configurado quien administra la plataforma. Tus mensajes privados no se envían.'],
    ['Mensajes', 'Viajan cifrados, pero no tienen cifrado de extremo a extremo. Un sistema automático busca señales de amenazas y de captación de menores, y una persona revisa cada aviso.'],
    ['Moderación', 'Las sanciones las decide una persona, con un motivo por escrito. Puedes apelar desde Ajustes.'],
    ['Tus derechos', 'En Ajustes puedes descargar tus datos y eliminar tu cuenta con todo su contenido.']]],
  en: ['Terms and privacy', 'Draft of December 2026, pending legal review.', [
    ['Who can use NEXUSFERA', 'People aged 13 or over. In some countries the minimum age for consent is higher and you need permission from a parent or guardian.'],
    ['What you publish', 'It is yours. You allow us to store it and show it to the audience of the place where you publish it. You can delete it at any time.'],
    ['What is not allowed', 'Exploiting or luring minors, threats, harassment, impersonation, scams and non-consensual sexual content. Talking about politics, religion or science, or disagreeing, does not break these rules.'],
    ['Data we keep', 'Email, date of birth, profile, posts, messages, reactions and the time you spend on each post, which is only used to order your recommendations. You can turn personalization off. We do not sell your data.'],
    ['Artificial intelligence', 'When you ask Nexus, request a translation or create exercises, that text is sent to the AI provider configured by whoever runs the platform. Your private messages are not sent.'],
    ['Messages', 'They are encrypted in transit but not end-to-end encrypted. An automatic system looks for signs of threats and of luring minors, and a person reviews each alert.'],
    ['Moderation', 'A person decides every sanction and gives a written reason. You can appeal from Settings.'],
    ['Your rights', 'In Settings you can download your data and delete your account with all its content.']]],
  fr: ['Conditions et confidentialité', 'Brouillon de décembre 2026, en attente de révision juridique.', [
    ['Qui peut utiliser NEXUSFERA', "Les personnes de 13 ans ou plus. Dans certains pays, l'âge minimal du consentement est plus élevé et l'accord d'un parent est nécessaire."],
    ['Ce que vous publiez', "Cela vous appartient. Vous nous autorisez à le conserver et à le montrer au public du lieu où vous le publiez. Vous pouvez le supprimer à tout moment."],
    ['Ce qui est interdit', "L'exploitation ou la sollicitation de mineurs, les menaces, le harcèlement, l'usurpation d'identité, les arnaques et les contenus sexuels non consentis. Parler de politique, de religion ou de science, ou être en désaccord, n'enfreint pas ces règles."],
    ['Données conservées', "E-mail, date de naissance, profil, publications, messages, réactions et temps passé sur chaque publication, utilisé uniquement pour classer vos recommandations. Vous pouvez désactiver la personnalisation. Nous ne vendons pas vos données."],
    ['Intelligence artificielle', "Quand vous interrogez Nexus, demandez une traduction ou créez des exercices, ce texte est envoyé au fournisseur d'IA configuré par l'administrateur. Vos messages privés ne sont pas envoyés."],
    ['Messages', "Ils sont chiffrés en transit, mais pas de bout en bout. Un système automatique cherche des signes de menaces et de sollicitation de mineurs, et une personne examine chaque alerte."],
    ['Modération', 'Chaque sanction est décidée par une personne, avec un motif écrit. Vous pouvez faire appel depuis les Réglages.'],
    ['Vos droits', 'Dans les Réglages, vous pouvez télécharger vos données et supprimer votre compte avec tout son contenu.']]],
} as const;
export default async function Terms() {
  const [title, note, parts] = D[await visitorLocale()];
  return <main className="plain"><Link className="brand" href="/"><Mark size={46} /><span>NEXUSFERA</span></Link><h1 style={{ marginTop: '2.5rem' }}>{title}</h1><p className="mute">{note}</p>{parts.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}</main>;
}
