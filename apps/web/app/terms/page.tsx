import Link from 'next/link';
import { visitorLocale } from '@/lib/session';
import { Mark } from '@/components/ui';
// Working draft that describes what the software really does. A lawyer must review it before a public launch.
const D = {
  es: ['Condiciones y privacidad', 'En vigor desde diciembre de 2026. Pendiente de revisión por un abogado antes de la apertura al público.', [
    ['1. Qué es NEXUSFERA', 'Una red social con inteligencia artificial para conectar, aprender, crear y descubrir. Al crear una cuenta o usarla, aceptas estas condiciones.'],
    ['2. Quién puede usarla', 'Debes tener 13 años o más. En países donde la edad mínima para consentir el tratamiento de datos sea mayor, necesitas el permiso de tu madre, padre o tutor.'],
    ['3. Tu cuenta', 'Eres responsable de tu contraseña y de lo que ocurra en tu cuenta. Hoy no hay recuperación de contraseña: si la pierdes, puedes perder el acceso. No suplantes a otras personas ni organizaciones.'],
    ['4. Tu contenido', 'Lo que publicas es tuyo. Nos concedes solo el permiso necesario para almacenarlo y mostrarlo al público del lugar donde lo publiques. Puedes borrarlo cuando quieras. Eres responsable de tener derecho a lo que subes.'],
    ['5. Lo que no se permite', 'Explotación o captación de menores; amenazas, acoso o incitación al odio; contenido sexual sin consentimiento; suplantación; spam o estafas; malware; intentar hackear, sobrecargar o dañar la plataforma o a sus usuarios, o acceder a datos ajenos. Hablar de política, religión, ciencia o temas polémicos, y discrepar, no infringe estas normas.'],
    ['6. Datos y privacidad', 'Guardamos: correo, fecha de nacimiento, perfil, publicaciones, mensajes, reacciones y el tiempo que dedicas a cada publicación (solo para ordenar tus recomendaciones; puedes desactivarlo). No vendemos tus datos. Puedes descargar todos tus datos y eliminar tu cuenta con todo su contenido desde Ajustes.'],
    ['7. Protección de menores', 'Adultos y menores no pueden compartir chats privados ni grupos; los menores no envían fotos por mensaje ni abren canales ni piden verificación. Un sistema automático detecta señales de captación y amenazas, y una persona revisa cada aviso.'],
    ['8. Inteligencia artificial (Nexus)', 'Cuando usas Nexus, pides traducciones o generas ejercicios, ese texto se envía al proveedor de IA configurado. Tus mensajes privados no se envían. La IA puede equivocarse: comprueba lo importante. La administración puede pausar la IA en cualquier momento.'],
    ['9. Mensajes y cifrado', 'Los mensajes viajan cifrados. Los chats privados entre adultos tienen cifrado de extremo a extremo con verificación de claves; los grupos, canales y chats con menores no, para permitir la protección de menores.'],
    ['10. Moderación y apelaciones', 'Podemos ocultar contenido o suspender o cerrar cuentas que incumplan estas normas, con un motivo. Puedes apelar desde Ajustes.'],
    ['11. Verificación', 'Las insignias las concede la administración tras comprobar pruebas; no implican respaldo de lo que publica esa cuenta. Cambiar tu nombre retira la insignia.'],
    ['12. Propiedad intelectual', 'El software, el nombre y la marca NEXUSFERA pertenecen a su titular y están protegidos; no se pueden usar ni copiar sin permiso por escrito.'],
    ['13. Sin garantías', 'El servicio se ofrece «tal cual», sin garantía de disponibilidad. No respondemos de daños derivados del uso, en la medida que permita la ley.'],
    ['14. Cambios', 'Podemos actualizar estas condiciones y la plataforma; los cambios importantes se anuncian en Novedades dentro de la app.'],
    ['15. Contacto', 'A través de la cuenta de GitHub del titular (Efra268).']]],
  en: ['Terms and privacy', 'In force since December 2026. Pending review by a lawyer before opening to the public.', [
    ['1. What NEXUSFERA is', 'A social network with artificial intelligence to connect, learn, create and discover. By creating an account or using it, you accept these terms.'],
    ['2. Who can use it', 'You must be 13 or over. In countries where the minimum age to consent to data processing is higher, you need permission from a parent or guardian.'],
    ['3. Your account', 'You are responsible for your password and for what happens in your account. There is no password recovery yet: if you lose it, you may lose access. Do not impersonate people or organisations.'],
    ['4. Your content', 'What you publish is yours. You grant us only the permission needed to store it and show it to the audience of the place where you publish it. You can delete it at any time. You are responsible for having the right to what you upload.'],
    ['5. What is not allowed', 'Exploiting or luring minors; threats, harassment or hate; non-consensual sexual content; impersonation; spam or scams; malware; attempting to hack, overload or damage the platform or its users, or access other people’s data. Talking about politics, religion, science or controversial topics, and disagreeing, does not break these rules.'],
    ['6. Data and privacy', 'We keep: email, date of birth, profile, posts, messages, reactions and the time you spend on each post (only to order your recommendations; you can turn it off). We do not sell your data. You can download all your data and delete your account with all its content from Settings.'],
    ['7. Protecting minors', 'Adults and minors cannot share private chats or groups; minors cannot send photos in messages, open channels or request verification. An automatic system detects signs of luring and threats, and a person reviews each alert.'],
    ['8. Artificial intelligence (Nexus)', 'When you use Nexus, request translations or create exercises, that text is sent to the configured AI provider. Your private messages are not sent. AI can be wrong: check what matters. Administrators can pause the AI at any time.'],
    ['9. Messages and encryption', 'Messages are encrypted in transit. Private chats between adults are end-to-end encrypted with key verification; groups, channels and chats involving a minor are not, so minor protection can work.'],
    ['10. Moderation and appeals', 'We may hide content or suspend or close accounts that break these rules, with a reason. You can appeal from Settings.'],
    ['11. Verification', 'Badges are granted by administrators after checking evidence; they do not endorse what the account publishes. Changing your name removes the badge.'],
    ['12. Intellectual property', 'The software, the name and the NEXUSFERA brand belong to their owner and are protected; they may not be used or copied without written permission.'],
    ['13. No warranty', 'The service is provided "as is", with no guarantee of availability. We are not liable for damages arising from use, to the extent the law allows.'],
    ['14. Changes', 'We may update these terms and the platform; significant changes are announced in What’s new inside the app.'],
    ['15. Contact', 'Through the owner’s GitHub account (Efra268).']]],
  fr: ['Conditions et confidentialité', 'En vigueur depuis décembre 2026. En attente de révision par un avocat avant l’ouverture au public.', [
    ['1. Qu’est-ce que NEXUSFERA', "Un réseau social avec intelligence artificielle pour se connecter, apprendre, créer et découvrir. En créant un compte ou en l'utilisant, vous acceptez ces conditions."],
    ['2. Qui peut l’utiliser', "Vous devez avoir 13 ans ou plus. Dans les pays où l'âge minimal du consentement au traitement des données est plus élevé, l'accord d'un parent est requis."],
    ['3. Votre compte', "Vous êtes responsable de votre mot de passe et de ce qui se passe sur votre compte. Il n'y a pas encore de récupération du mot de passe : si vous le perdez, vous pouvez perdre l'accès. N'usurpez pas l'identité de personnes ou d'organisations."],
    ['4. Votre contenu', "Ce que vous publiez vous appartient. Vous nous accordez seulement l'autorisation nécessaire pour le conserver et le montrer au public du lieu où vous le publiez. Vous pouvez le supprimer à tout moment. Vous êtes responsable d'avoir le droit sur ce que vous envoyez."],
    ['5. Ce qui est interdit', "L'exploitation ou la sollicitation de mineurs ; menaces, harcèlement ou haine ; contenus sexuels non consentis ; usurpation d'identité ; spam ou arnaques ; logiciels malveillants ; tenter de pirater, surcharger ou endommager la plateforme ou ses utilisateurs, ou accéder aux données d'autrui. Parler de politique, de religion, de science ou de sujets polémiques, et être en désaccord, n'enfreint pas ces règles."],
    ['6. Données et confidentialité', "Nous conservons : e-mail, date de naissance, profil, publications, messages, réactions et le temps passé sur chaque publication (uniquement pour classer vos recommandations ; désactivable). Nous ne vendons pas vos données. Vous pouvez télécharger toutes vos données et supprimer votre compte avec tout son contenu depuis les Réglages."],
    ['7. Protection des mineurs', "Adultes et mineurs ne peuvent pas partager de messages privés ni de groupes ; les mineurs n'envoient pas de photos par message, n'ouvrent pas de canaux et ne demandent pas de vérification. Un système automatique détecte les signes de sollicitation et de menaces, et une personne examine chaque alerte."],
    ['8. Intelligence artificielle (Nexus)', "Quand vous utilisez Nexus, demandez des traductions ou créez des exercices, ce texte est envoyé au fournisseur d'IA configuré. Vos messages privés ne sont pas envoyés. L'IA peut se tromper : vérifiez l'essentiel. L'administration peut mettre l'IA en pause à tout moment."],
    ['9. Messages et chiffrement', "Les messages sont chiffrés en transit. Les discussions privées entre adultes sont chiffrées de bout en bout avec vérification des clés ; les groupes, canaux et discussions avec un mineur ne le sont pas, afin de permettre la protection des mineurs."],
    ['10. Modération et appels', "Nous pouvons masquer du contenu ou suspendre ou fermer des comptes qui enfreignent ces règles, avec un motif. Vous pouvez faire appel depuis les Réglages."],
    ['11. Vérification', "Les badges sont accordés par l'administration après vérification des preuves ; ils ne cautionnent pas ce que le compte publie. Changer de nom retire le badge."],
    ['12. Propriété intellectuelle', "Le logiciel, le nom et la marque NEXUSFERA appartiennent à leur titulaire et sont protégés ; ils ne peuvent être utilisés ni copiés sans autorisation écrite."],
    ['13. Aucune garantie', "Le service est fourni « tel quel », sans garantie de disponibilité. Nous ne sommes pas responsables des dommages liés à l'usage, dans la mesure permise par la loi."],
    ['14. Modifications', "Nous pouvons mettre à jour ces conditions et la plateforme ; les changements importants sont annoncés dans Nouveautés dans l'application."],
    ['15. Contact', "Via le compte GitHub du titulaire (Efra268)."]]],
} as const;
export default async function Terms() {
  const [title, note, parts] = D[await visitorLocale() as keyof typeof D] ?? D.es;
  return <main className="plain"><Link className="brand" href="/"><Mark size={46} /><span>NEXUSFERA</span></Link><h1 style={{ marginTop: '2.5rem' }}>{title}</h1><p className="mute">{note}</p>{parts.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}<p className="mute" style={{ marginTop: '2rem' }}><Link href="/privacidad">→ Política de privacidad</Link></p></main>;
}
