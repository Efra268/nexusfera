import { randomBytes } from 'node:crypto';
import { closeDb, engine, one, q } from './client';
import { signup, userByToken, type Me } from '@nexusfera/modules/auth/auth';
import { audit } from '@nexusfera/security/guard';

/** Commands: migrate | make-admin <email> | demo. With the embedded database, stop the app first: only one process may open it. */
const [cmd, arg] = process.argv.slice(2);
// Set DEMO_PASSWORD to choose it; otherwise a new one is generated and printed once.
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || randomBytes(12).toString('base64url');

async function demo() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo content is not allowed in production.');
  if (await one(`SELECT 1 FROM users WHERE email='demo.ada@example.com'`)) return console.log('Demo content is already there.');
  const { createPost, addComment, react } = await import('@nexusfera/modules/social-network/posts');
  const { follow, updateProfile } = await import('@nexusfera/modules/social-network/people');
  const { createCommunity, joinCommunity } = await import('@nexusfera/modules/communities/communities');
  const { startConversation, sendMessage } = await import('@nexusfera/modules/messaging/messaging');
  const person = async (handle: string, name: string, bio: string, locale: 'es' | 'en' | 'fr', interests: string[]): Promise<Me> => {
    const token = await signup({ email: `demo.${handle}@example.com`, password: DEMO_PASSWORD, name: `${name} (demo)`, handle: `demo_${handle}`, birthdate: '1990-05-10', country: 'SV', locale, interests }, 'cli', '');
    const me = (await userByToken(token))!;
    await updateProfile(me, { bio: `Cuenta de demostración. ${bio}` } as any);
    return me;
  };
  const ada = await person('ada', 'Ada Ríos', 'Profesora de matemáticas.', 'es', ['math', 'science', 'technology']);
  const leo = await person('leo', 'Léo Martin', 'Historien et lecteur.', 'fr', ['history', 'philosophy', 'literature']);
  const sam = await person('sam', 'Sam Okoro', 'I make short films about space.', 'en', ['science', 'arts', 'entertainment']);
  const write = (me: Me, body: string, extra: object = {}) => createPost(me, { body, media: [], poll: [], ...extra } as any) as Promise<any>;
  const slug = await createCommunity(ada, { name: 'Matemáticas sin miedo', description: 'Dudas, trucos y problemas para cualquier nivel.', topic: 'math', isPrivate: false });
  await joinCommunity(sam, slug); await joinCommunity(leo, slug);
  const a = await write(ada, 'Un truco para comprobar una multiplicación: suma las cifras de cada número hasta quedarte con una sola. Si 23 × 14 = 322, entonces 5 × 5 = 25 → 7, y 3 + 2 + 2 = 7. Si no coinciden, hay un error. #matematicas #trucos');
  const b = await write(sam, 'Light from the Sun takes a little over eight minutes to reach us. If it went out, we would keep seeing it shine for those eight minutes. #space #science');
  const c = await write(leo, "La bibliothèque d'Alexandrie n'a sans doute pas disparu en un seul incendie : son déclin s'est étalé sur plusieurs siècles. #histoire");
  await write(ada, '¿Cómo preferís estudiar un tema nuevo?', { poll: ['Con ejercicios', 'Leyendo teoría', 'Viendo vídeos', 'Explicándoselo a alguien'] });
  await write(leo, '¿Puede una máquina ser responsable de lo que hace, o la responsabilidad es siempre de quien la diseña y la usa? #filosofia #ia');
  await write(ada, 'Reto de la semana: encuentra tres números enteros consecutivos cuya suma sea 72. #matematicas', { communitySlug: slug });
  const first = await addComment(sam, a.id, 'I never knew this one. Does it catch every mistake?') as any;
  await addComment(ada, a.id, 'No todos: si cambias el orden de dos cifras no lo detecta. Sirve como primera comprobación.', first?.id);
  await react(leo, a.id, 'insight'); await react(sam, a.id, 'like'); await react(ada, b.id, 'love'); await react(sam, c.id, 'insight');
  for (const [x, y] of [[ada, sam], [sam, ada], [leo, ada], [ada, leo]]) await follow(x, y.id, true);
  const chat = await startConversation(sam, { kind: 'direct', title: '', members: [ada.id] });
  await sendMessage(sam, chat, 'Hi Ada! Would you check the numbers in my next film?');
  await sendMessage(ada, chat, '¡Claro! Mándame el guion cuando lo tengas.');
  console.log(`Demo accounts (password: ${DEMO_PASSWORD}):\n  demo.ada@example.com\n  demo.leo@example.com\n  demo.sam@example.com`);
}
try {
  if (cmd === 'migrate') console.log(`Database ready (${(await engine()).kind}).`);
  else if (cmd === 'demo') await demo();
  else if (cmd === 'make-admin' && arg) {
    const [u] = await q(`UPDATE users SET role='admin' WHERE lower(email)=lower($1) RETURNING id`, [arg]);
    if (!u) throw new Error(`No account uses ${arg}. Create it in the app first.`);
    // Also give the founder (CEO) gold badge, unless this account already has a badge.
    await q(`UPDATE profiles SET verified=$2 WHERE user_id=$1 AND verified IS NULL`, [u.id, JSON.stringify({ kind: 'founder', topic: null, title: 'NEXUSFERA', since: new Date().toISOString() })]);
    await audit('admin.role', { userId: u.id, severity: 'warning', detail: { target: u.id, role: 'admin', via: 'cli' } });
    console.log(`${arg} is now an administrator with the founder badge.`);
  } else { console.log('Usage: npm run db:migrate | npm run db:demo | npm run make-admin -- you@example.com'); process.exitCode = 1; }
} catch (e: any) { console.error(e.message); process.exitCode = 1; } finally { await closeDb(); }
