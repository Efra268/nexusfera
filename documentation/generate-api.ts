import { writeFileSync } from 'node:fs';
import { z } from 'zod';
import { ROUTES } from '@nexusfera/modules/api/routes';
// npm run docs:api — the reference is written from the routes the server really uses.
const type = (s: any): string => s.enum ? s.enum.map((x: any) => JSON.stringify(x)).join(' \\| ') : s.anyOf ? s.anyOf.map(type).join(' \\| ') : s.const !== undefined ? JSON.stringify(s.const) : s.type === 'array' ? `(${type(s.items)})[]` : s.type === 'object' ? `{ ${Object.entries(s.properties ?? {}).map(([k, v]) => `${k}: ${type(v)}`).join(', ')} }` : s.format ?? s.type ?? 'any';
const body = (r: (typeof ROUTES)[number]) => { if (!r.schema) return ''; const j: any = z.toJSONSchema(r.schema, { io: 'input', unrepresentable: 'any' }); return Object.entries(j.properties ?? {}).map(([k, v]) => `\`${k}\`${j.required?.includes(k) ? '' : '?'}: ${type(v)}`).join('<br>'); };
writeFileSync('documentation/API.md', `# API de NEXUSFERA

Generado con \`npm run docs:api\` a partir de las rutas reales. Todo cuelga de \`/api\`.

- Sesión: cookie \`nx_session\` (HttpOnly). Acceso: public, restricted (también cuentas suspendidas), user, moderator, admin.
- Toda escritura exige la cabecera \`Origin\` del propio sitio.
- Errores: \`{ "error": "código", "fields"?: [...] }\` con el estado HTTP correspondiente.
- \`POST /ai/chat\` responde NDJSON, un evento por línea: conversation, plan, agent, delta, done, error.

| Método | Ruta | Acceso | Qué hace | Cuerpo |
|---|---|---|---|---|
${ROUTES.map((r) => `| ${r.method} | \`${r.path}\` | ${r.access} | ${r.about.replaceAll('|', '\\|')} | ${body(r)} |`).join('\n')}
`);
console.log(`${ROUTES.length} routes documented.`);
