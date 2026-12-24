# Discord bot for selling systems

The bot only works in servers you activate. In any other server it has no commands and does nothing.
All bot text is in English.

## How selling works
1. **Your server** (any server you own) gets `/owner` and `/pricing`. Like every server, it only gets the systems you activate: `/owner add systems:all` (server_id defaults to the current server).
2. A buyer orders in your store (`/setup` with the Store type builds a full sales server, or `/shop panel`). They enter their server ID in the order form.
3. When they pay, press **Mark as paid** in the order channel. The bot activates their server with the systems in that product right away.
4. You can also do it by hand: `/owner add server_id:123... systems:tickets, games days:30`

## Updating a server after bot updates
`/update-server` uses the template from `/setup` (or pick another). It moves existing channels to the right category with the right permissions, adds missing channels, categories and roles, and re-posts bot panels (`refresh_panels`, default on). Settings, coins, levels, tickets, forms and store data are kept. `remove_extra:true` also deletes channels that are not in the template (open tickets and orders are kept).

## Server coins
- Members earn coins by chatting (2-6 a minute), voice (10 every 5 minutes with others), `/daily`, `/work`, games, and coin packs bought with Robux.
- Every bot product can be paid with coins: the buyer presses **Pay with coins** in the order and their server is activated right away.
- `/shop bot-products` creates all bot products with coin prices (default 1 $ = 1000 coins, change with `/shop coin-rate`) and 3 Robux coin packs. Robux orders are confirmed by staff with **Mark as paid**, which adds the coins.
- `/earn` shows members how to earn.

## Owner commands
| Command | What it does |
|---|---|
| `/owner add` | Activate a server by ID, with `all` or a list of systems. Optional expiry in days and a note |
| `/owner remove` | Remove some systems, or the whole license |
| `/owner list` / `/owner info` | See licensed servers |
| `/owner systems` | All system keys and prices |
| `/owner price` / `/owner currency` | Change prices and currency (default `$`) |
| `/owner invite` | Bot invite link for buyers |
| `/owner panel` | Private 🔐・license-panel channel with buttons: add a server by ID, pick systems from a menu, edit, remove |
| `/pricing` | Post the price list |

## Systems (keys for `/owner add`)
| Key | System | Default price | Commands |
|---|---|---|---|
| `builder` | Server Builder | $10 | `/setup` (a wizard with up to 20 questions: server type, size, extras, color, name, welcome, rules, safety, level ups, start coins, fun channels, Join to Create, AFK, notifications, slowmode, swear filter, raids, scam links, chat revive and existing channels, then it builds the server. Types: Gaming, Community, Study, Store, ER:LC Roleplay, Basic, and, for the bot owner only, 🧪 Test Lab and 🛟 Bot Support Server (updates, status, help, bug reports, Premium pricing and store, tickets, staff): one channel per system with a guide and a checklist) · `/update-server` (re-sync to the template, keeps all data) |
| `tickets` | Tickets | $5 | `/ticket-setup` `/ticket` |
| `giveaways` | Giveaways | $3 | `/giveaway` |
| `moderation` | Moderation | $5 | `/warn` `/warnings` `/clearwarns` `/timeout` `/untimeout` `/kick` `/ban` `/unban` `/clear` `/slowmode` `/lock` `/unlock` |
| `automod` | AutoMod & Logs | $4 | automatic, set with `/settings automod` `/settings logs` |
| `welcome` | Welcome | $2 | automatic, set with `/settings welcome` `/settings welcome-image` `/settings welcome-test` `/settings goodbye` `/settings autorole` |
| `forms` | Forms | $4 | `/form` · spam answers are blocked and staff see a seriousness score |
| `utility` | Utility | $2 | `/suggest` `/poll` `/announce` `/serverinfo` `/userinfo` |
| `games` | Games | $4 | `/rps` `/tictactoe` `/trivia` `/guess` `/slots` `/8ball` `/coinflip` `/dice` |
| `economy` | Economy | $6 | `/balance` `/daily` `/work` `/pay` `/richest` `/earn` `/eco` |
| `levels` | Levels | $5 | `/rank` `/levels` `/levelrole` |
| `buttonroles` | Button Roles | $3 | `/rolepanel` |
| `autoresponder` | Auto Responder | $3 | `/autoresponse` |
| `reminders` | Reminders | $2 | `/remind` `/reminders` |
| `shop` | Store & Orders | $8 | `/shop` |
| `starboard` | Starboard | $2 | `/starboard` |
| `tempvoice` | Temp Voice (Join to Create) | $4 | `/tempvoice` `/voice` |
| `counting` | Counting | $2 | `/counting` |
| `birthdays` | Birthdays | $2 | `/birthday` |
| `invites` | Invite Tracker | $4 | `/invites` |
| `serverstats` | Server Stats | $3 | `/stats` |
| `afk` | AFK | $1 | `/afk` |
| `sticky` | Sticky Messages | $2 | `/sticky` |
| `confessions` | Confessions | $2 | `/confess` `/confessions` |
| `embeds` | Embed Builder | $2 | `/embed` `/say` |
| `erlc` | ER:LC Integration | $8 | `/erlc connect/setup/status/players/staff/logs/vehicles/command` `/session start/shutdown/vote/boost` · live status message and game log feed every minute |
| `staff` | Staff Management | $5 | `/shift` (panel with buttons, weekly leaderboard) `/staff config` `/infract` `/infractions` `/promote` `/loa` |
| `tags` | Tags | $2 | `/tag` |
| `reputation` | Reputation | $2 | `/rep` |
| `social` | Social | $2 | `/social` (hug, pat, marry, profile) |
| `colorroles` | Color Roles | $2 | `/color` |
| `activity` | Activity Stats | $2 | `/activity` |
| `casino` | Casino | $4 | `/casino` (blackjack, roulette, crash, double; needs Economy) |
| `pets` | Pets | $3 | `/pet` |
| `fishing` | Fishing | $3 | `/fish` |
| `wordchain` | Word Chain | $2 | `/wordchain` |
| `wordle` | Wordle | $2 | `/wordle` |
| `modmail` | ModMail | $4 | `/modmail` + DMs to the bot |
| `reports` | Reports | $2 | `/report` |
| `antiraid` | Anti-Raid | $4 | `/antiraid` (join flood lockdown, new account filter, ghost pings) |
| `massrole` | Mass Role | $2 | `/massrole` |
| `temproles` | Temp Roles | $2 | `/temprole` |
| `reactionroles` | Reaction Roles | $2 | `/reactionrole` |
| `youtube` | YouTube Alerts | $3 | `/youtube` |
| `scheduler` | Scheduled Messages | $2 | `/schedule` |
| `bump` | Bump Reminder | $1 | `/bumpreminder` |
| `channeltools` | Channel Tools | $3 | `/channeltools` (auto thread, media only, auto delete, auto publish) |
| `cleanchat` | Clean Chat & Trust | $5 | Swear filter (English + Hebrew) with auto warnings, `⚠️ Restricted` role after 3 until staff review (buttons), `/appeal`, `/trust` score, `🌟 Trusted` role, nickname cleaner, repeat spam filter · `/cleanchat` |
| `quests` | Daily Quests | $4 | `/quest view/claim/leaderboard` · 3 new quests a day (chat, react, voice, words), coins and a bonus |
| `highlight` | Highlights | $2 | `/highlight add/remove/list/clear` · DM when someone says your word |
| `achievements` | Achievements | $3 | `/achievements view/all/leaderboard` · 18 badges |
| `goals` | Server Goals | $2 | `/goal create/list/delete` · live progress bar for members, boosts or messages |
| `qotd` | Question of the Day | $2 | `/config` · daily question with an answers thread |
| `chatrevive` | Chat Revive | $2 | `/config` · a topic when the chat is quiet |
| `autoslowmode` | Auto Slowmode | $2 | `/config` · slowmode on fast chats, off when calm |
| `stickyroles` | Sticky Roles | $2 | `/config` · roles come back when members rejoin |
| `linkguard` | Link Guard | $3 | `/config` · blocks scam and phishing links |
| `streaks` | Chat Streaks | $2 | `/config` · daily 🔥 streaks with milestones |

Every licensed server also gets `/help` and `/settings`. Games give coins when the server also has Economy.

## Setup
- Discord developer portal → Bot: turn on **Server Members Intent** and **Message Content Intent**
- Railway variables: `DISCORD_TOKEN`, `DATA_DIR=/data` (volume mounted at `/data`)
- Optional: `OWNER_IDS` (comma separated user IDs) if the bot owner is not detected automatically

## Adding a new system

Put a file in `src/plugins/` that exports `key`, `system` (name, emoji, price, desc, commands, buttons), `commands` and `handleCommand`, plus any of `handleButton`, `handleModal`, `onMessage`, `onReactionAdd`, `onReactionRemove`, `onVoice`, `onMemberAdd`, `onMemberRemove`, `onInviteCreate`, `onInviteDelete`, `start(client, enabled)`. Then add it to `src/plugins/index.js`. Licensing, the price list, the shop and `/help` pick it up automatically.

## ER:LC

1. In ER:LC open your private server → Settings → ER:LC API and copy the server key.
2. In Discord: `/erlc connect key:<server key>` (the key is stored privately and never shown again).
3. `/setup` and pick ER:LC Roleplay. It builds the whole server and sets the status, sessions, game log, shifts, infractions, promotions and leave channels automatically. Or set them by hand with `/erlc setup` and `/staff config`.

The bot calls the official PRC API (`https://api.erlc.gg/v2`) once a minute per server and respects its rate limits.

`/config` opens a settings screen (menus and buttons) for systems without their own command. Plugins join it by exporting `settings: { cfg, fields }`. The bot is at 99 of Discord's 100 commands per server with every system, so new systems should use `/config` instead of new commands.

## One command per system
Every system has one slash command that opens a menu (for example `/giveaway` → Start, End, Reroll, List). Picking an action runs it, or opens a form with member, channel and role pickers for what it needs. Members only see the actions they have permission for. Under the hood each action calls the old command handler (`src/menus.js`), so the old subcommand definitions are still the source of every action. This keeps the bot at about 55 commands per server instead of 99.

## Website

`site/` is the bot's website (no dependencies). Run it with `npm start --prefix site`.
- `site/public/config.js`: the site's name, the bot invite link, and the support server link.
- `card.png` is the picture shown when the link is shared, and `icon.png` is the tab icon. If the name or the address changes, also change the `og:` lines at the top of `index.html` and `dashboard.html`.
- System names, texts and commands come from the bot's code. After changing them run `npm run site:data`. The site never mentions Server Builder or prices, and the dashboard shows it only to the bot owner.
- Languages: English is written in `index.html`, the others are in `site/public/lang-<code>.json`, and the list is in `lang.js`. After changing an English text, change it in those files too. `npm run site:data` tells which languages miss a text. The dashboard is in English.
- Only the systems listed under `GROUPS` in `site/public/groups.js` are shown. To show another one, add its key to a group there.
- To host it on Railway, add a separate service from this repository with root directory `/site`.

### Dashboard
`/dashboard.html` lets anyone with Manage Server change the bot's settings and run its actions.
- The bot answers the dashboard's requests itself (`src/web/`, port `DASHBOARD_PORT`, default 8081). It needs no public address: the website forwards `/api/` to it. Set `BOT_API` on the website service to `http://${{discord-bot.RAILWAY_PRIVATE_DOMAIN}}:8081`.
- In the Discord Developer Portal, OAuth2, Redirects, add `https://<website address>/dashboard.html`. No client secret is needed.
- Discord permissions are checked on every request. New commands show up by themselves when they have a default permission; the lists in `src/web/actions.js` add, hide or mark others. Settings are in `src/web/panels.js`, plus every plugin that exports `settings`.
- A new system also needs its key in a group under `DASH_GROUPS` in `site/public/groups.js`.
- The bot owner's Visitors page (`src/web/visits.js`) shows visits per day and who signed in, kept for 90 days. The website reports each opened page to the bot. Addresses are never saved.
- A system turned off in the dashboard is stored in the server's `off` list, which `license.enabledSystems()` leaves out.

## Free and Premium
Every server that adds the bot gets every system right away. `OWNER_ONLY` in `src/systems.js` (Server Builder, `/setup`) exists only in the bot owner's servers and is hidden everywhere else. `PAID` (empty now) would list systems with `premium: true` and needs a license from `/owner panel`. `license.enabledSystems()` returns the free systems plus the bought ones.

## Backups
`/owner backup` sends the whole data file (`db.json`: settings, coins, levels, licenses) to your DMs. `/owner restore` with that file loads it back, and sends you the old data first. The bot also DMs every owner a backup once a day.

## Update mode
`/owner maintenance on:true` (optional `message`) stops the bot: it ignores messages and answers every command, button and menu with a short "update in progress" notice. The bot owner can still use everything. `on:false` turns it off. It survives restarts. Setting `MAINTENANCE=1` on the host also turns it on. The dashboard can check `require('./maintenance').isOn()`.
