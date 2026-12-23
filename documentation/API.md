# API de NEXUSFERA

Generado con `npm run docs:api` a partir de las rutas reales. Todo cuelga de `/api`.

- Sesión: cookie `nx_session` (HttpOnly). Acceso: public, restricted (también cuentas suspendidas), user, moderator, admin.
- Toda escritura exige la cabecera `Origin` del propio sitio.
- Errores: `{ "error": "código", "fields"?: [...] }` con el estado HTTP correspondiente.
- `POST /ai/chat` responde NDJSON, un evento por línea: conversation, plan, agent, delta, done, error.

| Método | Ruta | Acceso | Qué hace | Cuerpo |
|---|---|---|---|---|
| POST | `/auth/signup` | public | Create an account and sign in | `email`: email<br>`password`: string<br>`name`: string<br>`handle`: string<br>`birthdate`: date<br>`locale`: "es" \| "en" \| "fr"<br>`interests`: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports")[]<br>`terms`: true |
| POST | `/auth/login` | public | Sign in | `email`: string<br>`password`: string |
| POST | `/auth/logout` | restricted | Sign out |  |
| GET | `/me` | restricted | Own profile, unread counts and AI availability |  |
| PATCH | `/me` | user | Edit own profile and privacy | `name`?: string<br>`bio`?: string<br>`country`?: string<br>`locale`?: "es" \| "en" \| "fr"<br>`interests`?: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports")[]<br>`show_presence`?: boolean<br>`read_receipts`?: boolean<br>`avatar_id`?: uuid \| null |
| POST | `/me/password` | user | Change password and sign out other devices | `current`: string<br>`next`: string |
| POST | `/me/delete` | restricted | Delete the account and everything in it | `password`: string |
| GET | `/me/export` | restricted | Download own data |  |
| GET | `/me/standing` | restricted | Moderation decisions about me and my appeals |  |
| POST | `/me/appeals` | restricted | Appeal a decision | `body`: string |
| GET | `/me/verification` | user | My badge and my last request |  |
| POST | `/me/verification` | user | Ask for a badge. proof: links or explanation, seen only by administrators | `kind`: "founder" \| "expert" \| "creator" \| "media" \| "official" \| "candidate"<br>`topic`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| null<br>`title`: string<br>`proof`: string |
| GET | `/notifications` | user | Notifications; marks them as read |  |
| GET | `/feed` | user | Feed. mode=for-you\|following\|latest\|discover, topic (only with latest), cursor |  |
| GET | `/feed/preferences` | user | Recommendation settings |  |
| PUT | `/feed/preferences` | user | Change recommendation settings | `personalized`: boolean<br>`diversity`: integer<br>`freshness`: integer<br>`learning`: integer<br>`muted_topics`: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports")[] |
| POST | `/feed/signals` | user | Reading activity used to rank the feed | `items`: ({ id: uuid, ms: integer })[] |
| GET | `/sidebar` | user | Trending tags and people to follow |  |
| GET | `/search` | user | Search posts, people and communities. q |  |
| GET | `/tags/:tag` | user | Posts with a hashtag |  |
| GET | `/saved` | user | Saved posts |  |
| GET | `/videos` | user | Posts with video |  |
| POST | `/posts` | user | Publish, quote or repost | `body`?: string<br>`topic`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports"<br>`media`?: (uuid)[]<br>`poll`?: (string)[]<br>`communitySlug`?: string<br>`repostOf`?: uuid |
| GET | `/posts/:id` | user | One post with comments |  |
| DELETE | `/posts/:id` | user | Delete own post (or as community staff) |  |
| PUT | `/posts/:id/reaction` | user | React; null removes the reaction | `kind`: "like" \| "insight" \| "love" \| "laugh" \| "disagree" \| null |
| PUT | `/posts/:id/saved` | user | Save or unsave | `on`: boolean |
| PUT | `/posts/:id/pin` | user | Keep own post first on own profile | `on`: boolean |
| POST | `/posts/:id/vote` | user | Vote in a poll | `option`: uuid |
| POST | `/posts/:id/not-interested` | user | Show less like this |  |
| POST | `/posts/:id/comments` | user | Comment or reply | `body`: string<br>`parentId`?: uuid |
| DELETE | `/comments/:id` | user | Delete own comment |  |
| POST | `/media` | user | Upload one image or video as the raw request body. For a file over 4 MiB: total=bytes, and only its first 4 MiB here |  |
| PUT | `/media/:id/parts/:n` | user | Next part of a large file, in order (1, 2, …), 4 MiB each but the last |  |
| GET | `/media/:id` | user | Image or video, with the permissions of where it was shared |  |
| GET | `/users/:handle` | user | Profile and posts |  |
| GET | `/people` | user | Find people by name, username, bio or role. q, kind (badge), topic |  |
| PUT | `/users/:id/follow` | user | Follow or unfollow | `on`: boolean |
| PUT | `/users/:id/block` | user | Block or unblock | `on`: boolean |
| POST | `/reports` | user | Report content or a person | `kind`: "post" \| "comment" \| "message" \| "user"<br>`id`: uuid<br>`reason`: "child_safety" \| "violence" \| "harassment" \| "sexual_content" \| "self_harm" \| "spam" \| "impersonation" \| "other"<br>`details`?: string |
| GET | `/conversations` | user | My conversations |  |
| POST | `/conversations` | user | Start a direct chat, group or public channel | `kind`: "direct" \| "group" \| "channel"<br>`title`?: string<br>`members`?: (uuid)[] |
| GET | `/channels` | user | Public channels |  |
| POST | `/channels/:id/join` | user | Join a public channel |  |
| GET | `/conversations/:id` | user | Messages; after=ISO date returns only newer ones |  |
| PUT | `/me/keys` | user | Publish my end-to-end public key (adults only) | `publicKey`: string |
| POST | `/conversations/:id/messages` | user | Send a message; encrypted=true for end-to-end text | `body`?: string<br>`mediaId`?: uuid<br>`encrypted`?: boolean |
| PUT | `/messages/:id/pin` | user | Pin a message for everyone in the conversation (up to 3) | `on`: boolean |
| DELETE | `/conversations/:id` | user | Leave a conversation |  |
| GET | `/communities` | user | Communities |  |
| POST | `/communities` | user | Create a community | `name`: string<br>`description`: string<br>`topic`: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports"<br>`isPrivate`: boolean |
| GET | `/communities/:slug` | user | Community and its posts |  |
| GET | `/communities/:slug/members` | user | Members |  |
| POST | `/communities/:slug/join` | user | Join, or ask to join if private |  |
| POST | `/communities/:slug/leave` | user | Leave |  |
| PUT | `/communities/:slug/members/:id` | user | Accept, promote or remove (null) a member | `role`: "member" \| "moderator" \| null |
| POST | `/ai/chat` | user | Ask Nexus. Streams one JSON event per line | `text`: string<br>`conversationId`?: uuid<br>`about`?: { kind: "post" \| "article", id: uuid }<br>`agents`?: ("stem" \| "humanities" \| "debate" \| "news" \| "creative" \| "translation")[] |
| GET | `/ai/chats` | user | My conversations with Nexus |  |
| GET | `/ai/chats/:id` | user | One conversation |  |
| DELETE | `/ai/chats/:id` | user | Delete one conversation with Nexus |  |
| POST | `/ai/rewrite` | user | Improve, shorten, tag or translate a text | `text`: string<br>`mode`: "improve" \| "shorten" \| "hashtags" \| "es" \| "en" \| "fr" |
| POST | `/posts/:id/translate` | user | Translate a post | `to`: "es" \| "en" \| "fr" |
| GET | `/learn` | user | Learning progress |  |
| POST | `/learn/quizzes` | user | Generate exercises | `subject`: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports"<br>`topic`: string<br>`level`: "basic" \| "intermediate" \| "advanced" |
| GET | `/learn/quizzes/:id` | user | Open exercises |  |
| POST | `/learn/quizzes/:id` | user | Submit answers and get the correction | `answers`: (integer)[] |
| GET | `/news` | user | Headlines and when they were last updated. lang, category |  |
| GET | `/news/:id/compare` | user | Similar articles from other publishers |  |
| GET | `/mod/reports` | moderator | Report queue. status |  |
| POST | `/mod/reports/:id` | moderator | Decide a report | `action`: "dismiss" \| "hide_content" \| "suspend" \| "ban"<br>`note`?: string<br>`days`?: integer |
| GET | `/mod/appeals` | moderator | Open appeals |  |
| POST | `/mod/appeals/:id` | moderator | Decide an appeal | `accept`: boolean |
| GET | `/admin/overview` | admin | Totals, health and security alerts |  |
| GET | `/admin/users` | admin | Find people. q |  |
| PUT | `/admin/users/:id/role` | admin | Change role | `role`: "user" \| "moderator" \| "admin" |
| POST | `/admin/users/:id/sanction` | admin | Suspend, ban or reinstate | `action`: "suspend" \| "ban" \| "reinstate"<br>`note`: string<br>`days`?: integer |
| GET | `/admin/verifications` | admin | Pending badge requests |  |
| POST | `/admin/verifications/:id` | admin | Approve (optionally with a corrected title) or reject with a reason | `approve`: boolean<br>`note`?: string<br>`title`?: string |
| PUT | `/admin/users/:id/verified` | admin | Grant or withdraw (null) a badge | `verified`: { kind: "founder" \| "expert" \| "creator" \| "media" \| "official" \| "candidate", topic: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| null, title: string } \| null |
| GET | `/admin/ai` | admin | Providers, routing, usage and cost |  |
| PUT | `/admin/ai` | admin | Change model routing, limits and agents | `routes`: { fast: ({ provider: string, model: string })[], deep: ({ provider: string, model: string })[] }<br>`daily_limit`: integer<br>`disabled_agents`: ("stem" \| "humanities" \| "debate" \| "news" \| "creative" \| "translation")[] |
