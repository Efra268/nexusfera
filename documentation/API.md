# API de NEXUSFERA

Generado con `npm run docs:api` a partir de las rutas reales. Todo cuelga de `/api`.

- Sesión: cookie `nx_session` (HttpOnly). Acceso: public, restricted (también cuentas suspendidas), user, moderator, admin.
- Toda escritura exige la cabecera `Origin` del propio sitio.
- Errores: `{ "error": "código", "fields"?: [...] }` con el estado HTTP correspondiente.
- `POST /ai/chat` responde NDJSON, un evento por línea: conversation, plan, agent, delta, done, error.

| Método | Ruta | Acceso | Qué hace | Cuerpo |
|---|---|---|---|---|
| POST | `/auth/signup` | public | Create an account and sign in | `email`: email<br>`password`: string<br>`name`: string<br>`handle`: string<br>`birthdate`: date<br>`country`: string<br>`locale`: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar"<br>`interests`: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university")[]<br>`timezone`?: string<br>`terms`: true |
| POST | `/auth/login` | public | Sign in | `email`: string<br>`password`: string |
| POST | `/auth/forgot` | public | Email a one-time password-reset code. email, locale | `email`: email<br>`locale`?: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar" |
| POST | `/auth/reset` | public | Set a new password with the emailed code. email, code, password | `email`: email<br>`code`: string<br>`password`: string |
| POST | `/auth/logout` | restricted | Sign out of the active account; drop to another on this device if there is one |  |
| GET | `/auth/accounts` | user | Accounts signed in on this device, active one marked |  |
| POST | `/auth/accounts/add` | user | Sign in to another account on this device without leaving this one | `email`: string<br>`password`: string |
| POST | `/auth/switch` | user | Switch the active account to another one on this device | `id`: uuid |
| POST | `/auth/accounts/remove` | user | Remove an account from this device and sign it out | `id`: uuid |
| GET | `/me` | restricted | Own profile, unread counts and AI availability |  |
| PATCH | `/me` | user | Edit own profile and privacy | `name`?: string<br>`bio`?: string<br>`country`?: string<br>`occupation`?: string<br>`university`?: string<br>`locale`?: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar"<br>`interests`?: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university")[]<br>`show_presence`?: boolean<br>`read_receipts`?: boolean<br>`private`?: boolean<br>`followers_public`?: boolean<br>`following_public`?: boolean<br>`timezone`?: string<br>`frame`?: string<br>`avatar_id`?: uuid \| null<br>`cover_id`?: uuid \| string \| null |
| GET | `/season/greeting` | user | A personalised season greeting (a gift; no AI quota spent) |  |
| POST | `/season/claim` | user | Claim a season gift: a commemorative badge plus the festive frame and cover | `season`: string |
| POST | `/stories` | user | Share a story (image or video). audience: public\|followers\|close\|select; allow lists the chosen viewers for select | `media_id`: uuid<br>`audience`?: "public" \| "followers" \| "close" \| "select"<br>`allow`?: (uuid)[] |
| GET | `/stories` | user | Story trays (authors with active stories I may see) |  |
| GET | `/stories/user/:id` | user | Active stories of one user |  |
| POST | `/stories/:id/view` | user | Mark a story as seen |  |
| GET | `/stories/:id/viewers` | user | Who viewed my story (owner only), with the count |  |
| DELETE | `/stories/:id` | user | Delete my story |  |
| POST | `/me/password` | user | Change password and sign out other devices | `current`: string<br>`next`: string |
| POST | `/me/delete` | restricted | Delete the account and everything in it | `password`: string |
| GET | `/me/export` | restricted | Download own data |  |
| GET | `/me/standing` | restricted | Moderation decisions about me and my appeals |  |
| POST | `/me/appeals` | restricted | Appeal a decision | `body`: string |
| GET | `/me/verification` | user | My badge and my last request |  |
| POST | `/me/verification` | user | Ask for a badge. proof: links or explanation, seen only by administrators | `kind`: "founder" \| "expert" \| "creator" \| "media" \| "official" \| "candidate"<br>`topic`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university" \| null<br>`title`: string<br>`proof`: string |
| GET | `/notifications` | user | Notifications; marks them as read |  |
| GET | `/me/push` | user | Web Push status: VAPID public key, whether this account has a subscription, and alert prefs |  |
| PUT | `/me/push` | user | Subscribe this device to Web Push | `endpoint`: string<br>`keys`: { p256dh: string, auth: string } |
| DELETE | `/me/push` | user | Unsubscribe this device from Web Push | `endpoint`: string |
| PUT | `/me/push/prefs` | user | Update Web Push alert preferences | `enabled`?: boolean<br>`social`?: boolean<br>`messages`?: boolean<br>`study`?: boolean |
| GET | `/feed` | user | Feed. mode=for-you\|following\|latest\|discover, topic (only with latest), kind=video\|text, focus=all\|learn\|debate (home selector), cursor |  |
| GET | `/feed/preferences` | user | Recommendation settings |  |
| PUT | `/feed/preferences` | user | Change recommendation settings | `personalized`: boolean<br>`diversity`: integer<br>`freshness`: integer<br>`learning`: integer<br>`muted_topics`: ("general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university")[] |
| POST | `/feed/signals` | user | Reading activity used to rank the feed | `items`: ({ id: uuid, ms: integer })[] |
| GET | `/sidebar` | user | Trending tags and people to follow |  |
| GET | `/search` | user | Search posts, people and communities. q |  |
| GET | `/tags/:tag` | user | Posts with a hashtag |  |
| GET | `/saved` | user | Saved posts |  |
| GET | `/videos` | user | Ranked video feed. mode, cursor |  |
| POST | `/posts` | user | Publish, quote or repost | `body`?: string<br>`topic`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`media`?: (uuid)[]<br>`poll`?: (string)[]<br>`communitySlug`?: string<br>`repostOf`?: uuid<br>`audience`?: "public" \| "close"<br>`scheduledAt`?: date-time<br>`kind`?: "post" \| "question" |
| GET | `/posts/:id` | user | One post with comments |  |
| GET | `/posts/:id/context` | user | Cached ethical-context note for a debate/news post, or null |  |
| POST | `/posts/:id/context` | user | Generate (if missing) and return the ethical-context note; spends AI quota on a cache miss |  |
| PATCH | `/posts/:id` | user | Edit the text of own post | `body`?: string |
| DELETE | `/posts/:id` | user | Delete own post (or as community staff) |  |
| PUT | `/posts/:id/reaction` | user | React; null removes the reaction | `kind`: "like" \| "insight" \| "love" \| "laugh" \| "disagree" \| null |
| PUT | `/posts/:id/saved` | user | Save or unsave | `on`: boolean |
| PUT | `/posts/:id/pin` | user | Keep own post first on own profile | `on`: boolean |
| POST | `/posts/:id/vote` | user | Vote in a poll | `option`: uuid |
| POST | `/posts/:id/not-interested` | user | Show less like this |  |
| POST | `/posts/views` | user | Mark posts as seen (unique viewers) | `ids`: (uuid)[] |
| POST | `/posts/:id/comments` | user | Comment or reply | `body`?: string<br>`parentId`?: uuid<br>`sticker`?: string<br>`mediaId`?: uuid |
| PUT | `/posts/:id/solution` | user | Verify an answer as the solution of a question (asker or community staff); null clears it | `commentId`: uuid \| null |
| PATCH | `/comments/:id` | user | Edit own comment | `body`: string |
| PUT | `/comments/:id/like` | user | Like or unlike a comment | `on`: boolean |
| POST | `/comments/:id/translate` | user | Translate a comment | `to`: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar" |
| DELETE | `/comments/:id` | user | Delete own comment |  |
| GET | `/stickers` | user | Built-in stickers and the viewer's own |  |
| POST | `/stickers` | user | Save an uploaded image as a sticker | `media_id`: uuid |
| DELETE | `/stickers/:id` | user | Delete one of my stickers |  |
| POST | `/media` | user | Upload one image or video as the raw request body. For a file over 4 MiB: total=bytes, and only its first 4 MiB here |  |
| POST | `/media/audio` | user | Upload a voice note (raw audio body). Subtitles are generated in the background |  |
| PUT | `/media/:id/parts/:n` | user | Next part of a large file, in order (1, 2, …), 4 MiB each but the last |  |
| GET | `/media/:id` | user | Image or video, with the permissions of where it was shared |  |
| GET | `/people/mention` | user | Suggest people to @-mention. q |  |
| GET | `/users/:handle` | user | Profile and posts |  |
| GET | `/users/:handle/academic` | user | Academic tab: shared decks, featured debates and the Aporte Intelectual index |  |
| GET | `/users/:handle/followers` | user | People who follow this user |  |
| GET | `/users/:handle/following` | user | People this user follows |  |
| GET | `/people` | user | Find people by name, username, bio or role. q, kind (badge), topic |  |
| PUT | `/users/:id/follow` | user | Follow or unfollow (a private account returns pending=true) | `on`: boolean |
| GET | `/follow-requests` | user | People waiting for me to approve their follow |  |
| POST | `/users/:id/accept-follow` | user | Approve a pending follow request |  |
| POST | `/users/:id/reject-follow` | user | Turn down a pending follow request |  |
| GET | `/close-friends` | user | My best-friends list |  |
| PUT | `/users/:id/close` | user | Add or remove someone from my best-friends list | `on`: boolean |
| PUT | `/users/:id/block` | user | Block or unblock | `on`: boolean |
| POST | `/reports` | user | Report content or a person | `kind`: "post" \| "comment" \| "message" \| "user"<br>`id`: uuid<br>`reason`: "child_safety" \| "violence" \| "harassment" \| "sexual_content" \| "self_harm" \| "spam" \| "impersonation" \| "other"<br>`details`?: string |
| GET | `/conversations` | user | My conversations |  |
| POST | `/conversations` | user | Start a direct chat, group or public channel | `kind`: "direct" \| "group" \| "channel"<br>`title`?: string<br>`members`?: (uuid)[] |
| POST | `/conversations/:id/members` | user | Add people to a group (its owner; adults and minors are never mixed) | `members`: (uuid)[] |
| GET | `/channels` | user | Public channels |  |
| POST | `/channels/:id/join` | user | Join a public channel |  |
| GET | `/conversations/:id` | user | Messages; after=ISO date returns only newer ones |  |
| PUT | `/me/keys` | user | Publish my end-to-end public key (adults only) | `publicKey`: string |
| POST | `/conversations/:id/messages` | user | Send a message; encrypted=true for end-to-end text | `body`?: string<br>`mediaId`?: uuid<br>`encrypted`?: boolean<br>`sticker`?: string |
| PUT | `/messages/:id/pin` | user | Pin a message for everyone in the conversation (up to 3) | `on`: boolean |
| DELETE | `/conversations/:id` | user | Leave a conversation |  |
| GET | `/communities` | user | Communities |  |
| POST | `/communities` | user | Create a community | `name`: string<br>`description`: string<br>`topic`: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`isPrivate`: boolean |
| GET | `/communities/:slug` | user | Community and its posts |  |
| GET | `/communities/:slug/questions` | user | Questions of a community; filter=open\|solved |  |
| GET | `/communities/:slug/members` | user | Members |  |
| POST | `/communities/:slug/join` | user | Join, or ask to join if private |  |
| POST | `/communities/:slug/leave` | user | Leave |  |
| PUT | `/communities/:slug/members/:id` | user | Accept, promote or remove (null) a member | `role`: "member" \| "moderator" \| null |
| POST | `/ai/chat` | user | Ask Nexus. Streams one JSON event per line | `text`: string<br>`conversationId`?: uuid<br>`about`?: { kind: "post" \| "article", id: uuid }<br>`agents`?: ("stem" \| "humanities" \| "health" \| "law" \| "intl" \| "business" \| "debate" \| "news" \| "creative" \| "translation")[] |
| GET | `/ai/chats` | user | My conversations with Nexus |  |
| GET | `/ai/chats/:id` | user | One conversation |  |
| DELETE | `/ai/chats/:id` | user | Delete one conversation with Nexus |  |
| POST | `/ai/rewrite` | user | Improve, shorten, tag or translate a text | `text`: string<br>`mode`: "improve" \| "shorten" \| "hashtags" \| "es" \| "en" \| "fr" |
| POST | `/ai/consult` | user | Ask NexusIA about a piece of text you send (used by the local modal in E2EE chats). Nothing is stored and no server-side reference is read. Spends your NexusIA quota. | `text`: string |
| POST | `/posts/:id/translate` | user | Translate a post | `to`: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar" |
| GET | `/learn` | user | Learning progress |  |
| POST | `/learn/quizzes` | user | Generate exercises. material_id: study from an uploaded material | `subject`: string<br>`topic`: string<br>`level`: "basic" \| "intermediate" \| "advanced"<br>`material_id`?: uuid |
| POST | `/learn/summary` | user | Key points of an uploaded material. mode=points\|detailed | `material_id`: uuid<br>`mode`: "points" \| "detailed" |
| POST | `/learn/guide` | user | Study guide from an uploaded material: faithful to the notes, expanded by NexusIA | `material_id`: uuid |
| GET | `/learn/materials` | user | My uploaded study materials |  |
| GET | `/learn/materials/search` | user | Search my study materials by keyword or meaning. q |  |
| POST | `/learn/materials` | user | Upload notes or a PDF to study from (raw body); subject and title in the query |  |
| DELETE | `/learn/materials/:id` | user | Delete a study material |  |
| GET | `/learn/quizzes/:id` | user | Open exercises |  |
| POST | `/learn/quizzes/:id` | user | Submit answers and get the correction | `answers`: (integer)[] |
| GET | `/learn/decks` | user | My flashcard decks and study streak |  |
| POST | `/learn/decks` | user | Create an empty flashcard deck | `title`: string<br>`material_id`?: uuid |
| POST | `/learn/decks/generate` | user | Build a flashcard deck from an uploaded material with NexusIA | `material_id`: uuid<br>`title`?: string |
| GET | `/learn/decks/:id` | user | A deck with its cards |  |
| DELETE | `/learn/decks/:id` | user | Delete a deck |  |
| GET | `/learn/decks/:id/due` | user | Cards due for review now |  |
| POST | `/learn/decks/:id/cards` | user | Add a card to a deck | `front`: string<br>`back`: string |
| DELETE | `/learn/cards/:id` | user | Delete a card |  |
| POST | `/learn/cards/:id/review` | user | Grade a card (0–5) to schedule its next review (SM-2). at: when reviewed (for offline replay) | `grade`: integer<br>`at`?: date-time |
| POST | `/learn/decks/:id/share` | user | Share a deck into a community | `slug`: string |
| POST | `/learn/decks/:id/clone` | user | Copy a deck (own or shared in a community) with fresh progress |  |
| GET | `/communities/:slug/decks` | user | Flashcard decks shared in a community |  |
| GET | `/study/notes` | user | My study notes |  |
| POST | `/study/notes` | user | Create a Markdown note, optionally linked to a material | `title`: string<br>`body`: string<br>`materialId`?: uuid |
| PATCH | `/study/notes/:id` | user | Edit a note | `title`?: string<br>`body`?: string<br>`materialId`?: uuid \| null |
| DELETE | `/study/notes/:id` | user | Delete a note |  |
| POST | `/study/notes/:id/flashcards` | user | Turn a note into a flashcard deck with NexusIA |  |
| POST | `/study/notes/:id/summary` | user | Summarise a note with NexusIA |  |
| GET | `/study/tasks` | user | My tasks, exams and deadlines |  |
| POST | `/study/tasks` | user | Add a task or exam with priority, subject and due date | `title`: string<br>`subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`priority`?: "low" \| "med" \| "high"<br>`kind`?: "task" \| "exam"<br>`dueAt`?: date-time \| null<br>`remind`?: boolean |
| PATCH | `/study/tasks/:id` | user | Edit or complete a task | `title`?: string<br>`subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`priority`?: "low" \| "med" \| "high"<br>`kind`?: "task" \| "exam"<br>`dueAt`?: date-time \| null<br>`done`?: boolean<br>`remind`?: boolean |
| DELETE | `/study/tasks/:id` | user | Delete a task |  |
| GET | `/study/schedule` | user | Weekly classes plus upcoming exams and deliverables |  |
| GET | `/study/classes` | user | My weekly class slots |  |
| POST | `/study/classes` | user | Add a weekly class | `subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`title`?: string<br>`location`?: string<br>`modality`?: "virtual" \| "presential"<br>`teacher`?: string<br>`startDate`?: date \| null<br>`endDate`?: date \| null<br>`weekday`: integer<br>`startMin`: integer<br>`endMin`: integer |
| PATCH | `/study/classes/:id` | user | Edit a weekly class | `subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`title`?: string<br>`location`?: string<br>`modality`?: "virtual" \| "presential"<br>`teacher`?: string<br>`startDate`?: date \| null<br>`endDate`?: date \| null<br>`weekday`?: integer<br>`startMin`?: integer<br>`endMin`?: integer |
| DELETE | `/study/classes/:id` | user | Delete a weekly class |  |
| POST | `/study/classes/check` | user | Check for overlapping classes on the same weekday and cycle | `weekday`: integer<br>`startMin`: integer<br>`endMin`: integer<br>`startDate`?: date \| null<br>`endDate`?: date \| null<br>`excludeId`?: uuid |
| GET | `/study/exams` | user | My exams with their dates and reminders |  |
| POST | `/study/exams` | user | Schedule an exam tied to a class, with early reminders | `title`: string<br>`subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`classId`?: uuid \| null<br>`at`: date-time<br>`location`?: string<br>`note`?: string<br>`remind`?: boolean<br>`offsets`?: (integer)[] |
| PATCH | `/study/exams/:id` | user | Edit an exam | `title`?: string<br>`subject`?: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university"<br>`classId`?: uuid \| null<br>`at`?: date-time<br>`location`?: string<br>`note`?: string<br>`remind`?: boolean<br>`offsets`?: (integer)[] |
| DELETE | `/study/exams/:id` | user | Delete an exam |  |
| GET | `/study/fx` | user | List of convertible currency codes and the rate date |  |
| GET | `/study/fx/convert` | user | Convert an amount between two currencies. from, to, amount |  |
| GET | `/study/fx/history` | user | Daily exchange-rate series (~30 days) for the fluctuation chart. from, to |  |
| GET | `/study/search` | user | Unified search across my own notes, classes, exams, tasks, decks, cards and materials. q |  |
| GET | `/study/focus` | user | Pomodoro focus stats and study streak |  |
| POST | `/study/focus` | user | Log a completed Pomodoro focus block (adds to the study streak) | `minutes`: integer |
| POST | `/study/cite` | user | Build an APA 7 / MLA citation from a DOI, link or manual data | `style`: "apa" \| "mla"<br>`doi`?: string<br>`url`?: string<br>`authors`?: (string)[]<br>`title`?: string<br>`year`?: string<br>`container`?: string<br>`publisher`?: string |
| POST | `/study/cite/lookup` | user | Fetch raw metadata for a DOI to prefill an APA 7 citation | `doi`: string |
| POST | `/study/cite/detect` | user | Find the passage to quote and its source details in a pasted text (AI, Learn pool) | `text`: string |
| POST | `/study/proofread` | user | Proofread text for spelling, clarity and formal academic tone | `text`: string |
| POST | `/study/translate` | user | Translate text into one of the eight supported languages | `text`: string<br>`to`: "es" \| "en" \| "fr" \| "pt" \| "it" \| "de" \| "ru" \| "ar" |
| POST | `/study/humanize` | user | Rewrite a draft so it reads naturally, keeping meaning and APA citations intact | `text`: string<br>`tone`: "formal" \| "essay" \| "synthesis" |
| GET | `/news` | user | Headlines and when they were last updated. lang, category, national, region |  |
| GET | `/health` | public | Liveness: ok plus the database engine in use |  |
| GET | `/cron/refresh` | public | Refresh news, drain the job queue and run daily upkeep; for an external scheduler |  |
| POST | `/metrics/install` | public | Record that the app was installed (PWA), reported by the client | `platform`?: string |
| GET | `/news/:id/compare` | user | Similar articles from other publishers |  |
| POST | `/feedback` | user | Send beta feedback: a bug or an idea | `kind`: "bug" \| "idea"<br>`message`: string<br>`path`?: string<br>`locale`?: string<br>`app`?: string |
| POST | `/ratings` | user | Rate the app (1–5 stars) with an optional comment | `stars`: integer<br>`comment`?: string |
| GET | `/ratings/me` | user | My current app rating, if any |  |
| GET | `/mod/reports` | moderator | Report queue. status |  |
| POST | `/mod/reports/:id` | moderator | Decide a report | `action`: "dismiss" \| "hide_content" \| "suspend" \| "ban"<br>`note`?: string<br>`days`?: integer |
| GET | `/mod/appeals` | moderator | Open appeals |  |
| POST | `/mod/appeals/:id` | moderator | Decide an appeal | `accept`: boolean |
| GET | `/admin/overview` | admin | Totals, health and security alerts |  |
| GET | `/admin/feedback` | admin | Beta feedback inbox |  |
| GET | `/admin/ratings` | admin | App rating summary and recent comments |  |
| GET | `/admin/users` | admin | Find people. q |  |
| PUT | `/admin/users/:id/role` | admin | Change role | `role`: "user" \| "moderator" \| "admin" |
| PUT | `/admin/users/:id/plus` | admin | Grant or extend Nexusfera Plus by days (0 removes it) | `days`: integer |
| POST | `/admin/users/:id/sanction` | admin | Suspend, ban or reinstate | `action`: "suspend" \| "ban" \| "reinstate"<br>`note`: string<br>`days`?: integer |
| GET | `/admin/verifications` | admin | Pending badge requests |  |
| POST | `/admin/verifications/:id` | admin | Approve (optionally with a corrected title) or reject with a reason | `approve`: boolean<br>`note`?: string<br>`title`?: string |
| PUT | `/admin/users/:id/verified` | admin | Grant or withdraw (null) a badge | `verified`: { kind: "founder" \| "expert" \| "creator" \| "media" \| "official" \| "candidate", topic: "general" \| "math" \| "science" \| "technology" \| "health" \| "history" \| "philosophy" \| "literature" \| "languages" \| "religion" \| "economics" \| "politics" \| "arts" \| "entertainment" \| "sports" \| "school" \| "highschool" \| "university" \| null, title: string } \| null |
| GET | `/admin/ai` | admin | Providers, routing, usage and cost |  |
| GET | `/admin/welcome` | admin | The post pinned as the welcome for new users |  |
| PUT | `/admin/welcome` | admin | Pin a post as the welcome for new users (postId null clears it) | `postId`: uuid \| null |
| PUT | `/admin/ai` | admin | Change model routing, limits and agents | `routes`: { fast: ({ provider: string, model: string })[], deep: ({ provider: string, model: string })[] }<br>`nexus_limit`: integer<br>`learn_limit`: integer<br>`disabled_agents`: ("stem" \| "humanities" \| "health" \| "law" \| "intl" \| "business" \| "debate" \| "news" \| "creative" \| "translation")[]<br>`paused`?: boolean |
| GET | `/academic/reports` | user | My long reports |  |
| POST | `/academic/reports` | user | Start a long report: retrieves citable sources and writes the outline | `topic`: string<br>`instructions`?: string<br>`sections`?: integer<br>`research`?: boolean<br>`stage`?: "school" \| "highschool" \| "university"<br>`material_ids`?: (uuid)[] |
| GET | `/academic/reports/:id` | user | A report with its sections and sources |  |
| PUT | `/academic/reports/:id/outline` | user | Edit, add, remove or reorder the sections | `sections`: ({ id: uuid, heading: string, brief: string })[] |
| POST | `/academic/reports/:id/write` | user | Write (or rewrite) one section, remembering the others | `sectionId`: uuid<br>`notes`?: string |
| DELETE | `/academic/reports/:id` | user | Delete a report |  |
| GET | `/academic/sessions` | user | My exam drills, labs or tasks. kind=exam\|lab\|task |  |
| DELETE | `/academic/sessions/:id` | user | Delete an exam drill, lab or task |  |
| POST | `/academic/exams` | user | Generate a mock mid-term: multiple choice, a case and development questions | `subject`: string<br>`topic`: string<br>`level`: "basic" \| "intermediate" \| "advanced"<br>`stage`?: "school" \| "highschool" \| "university"<br>`material_ids`?: (uuid)[] |
| GET | `/academic/exams/:id` | user | A mock exam (answers only after grading) |  |
| POST | `/academic/exams/:id` | user | Submit and get the correction with explanations | `mcq`: (integer)[]<br>`open`: (string)[] |
| POST | `/academic/labs` | user | Build a lab report template | `subject`: string<br>`topic`: string<br>`instructions`?: string<br>`stage`?: "school" \| "highschool" \| "university"<br>`material_ids`?: (uuid)[] |
| GET | `/academic/labs/:id` | user | A lab template and my notes |  |
| PUT | `/academic/labs/:id` | user | Save checklist, readings and conclusions | `checked`: (integer)[]<br>`readings`: string<br>`conclusions`: string |
| POST | `/academic/tasks` | user | Open an exercise with the tutor | `statement`: string<br>`subject`?: string<br>`stage`?: "school" \| "highschool" \| "university"<br>`material_ids`?: (uuid)[] |
| GET | `/academic/tasks/:id` | user | An exercise with its hints and checks |  |
| POST | `/academic/tasks/:id/hint` | user | Next hint, never the answer |  |
| POST | `/academic/tasks/:id/check` | user | Check my answer | `answer`: string |
| POST | `/academic/tasks/:id/solution` | user | Worked solution, after trying |  |
| POST | `/academic/talks` | user | Slides and script for N minutes | `report_id`?: uuid<br>`material_id`?: uuid<br>`minutes`: integer<br>`stage`?: "school" \| "highschool" \| "university" |
| GET | `/academic/talks/:id` | user | A presentation with its jury rehearsal |  |
| POST | `/academic/talks/:id/question` | user | Next demanding question from the mock jury |  |
| POST | `/academic/talks/:id/answer` | user | Answer and get an evaluation | `answer`: string |
| GET | `/teamwork` | user | Assignments of a community or group. community=slug \| conversation=id |  |
| POST | `/teamwork` | user | Create an assignment and its sections | `community`?: string<br>`conversation`?: uuid<br>`title`: string<br>`instructions`?: string<br>`dueAt`?: date-time \| null<br>`headings`: (string)[] |
| GET | `/teamwork/:id` | user | An assignment with its sections and members |  |
| DELETE | `/teamwork/:id` | user | Delete an assignment (coordinator) |  |
| POST | `/teamwork/:id/sections` | user | Add a section (coordinator) | `heading`: string |
| PATCH | `/teamwork/:id/sections/:section` | user | Assign, date, write or change the status of a section | `version`: integer<br>`heading`?: string<br>`assignee`?: uuid \| null<br>`dueAt`?: date-time \| null<br>`status`?: "pending" \| "review" \| "done"<br>`content`?: string<br>`refs`?: string |
| DELETE | `/teamwork/:id/sections/:section` | user | Remove a section (coordinator) |  |
| GET | `/teamwork/:id/draft` | user | Assemble the parts into one document with each reference once |  |
| POST | `/teamwork/:id/unify` | user | Unify the tone with the assistant (coordinator) |  |
| GET | `/billing/status` | user | Whether the user has Plus and whether buying is available |  |
| POST | `/billing/checkout` | user | Start paying for Plus (Wompi or Stripe Checkout); returns { url } |  |
| POST | `/billing/portal` | user | Where to manage Plus (Stripe portal, or the Plus page with Wompi); returns { url } |  |
