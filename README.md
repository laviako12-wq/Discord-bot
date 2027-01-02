# BotForge

Build your own Discord bot with no code. Level up to unlock 131 systems, earn coins, get Premium, and join the creator program.

This is the version that runs on its own server, with real accounts (username + password).

## What's inside

| File | What it does |
|---|---|
| `server.js` | The server: accounts, passwords, database, who can read and write what, anti-cheat checks |
| `runner.js` | Runs people's bots on Discord |
| `official.js` | The official BotForge bot that runs your own BotForge Discord server |
| `public/index.html` | The website |
| `public/thumb.png` | The picture that shows when you share a link |
| `package.json` | The list of packages the server needs |

- Passwords are stored hashed with bcrypt, so nobody can read them, not even the owner.
- Logins use a secure cookie. After 20 wrong tries in 15 minutes, logging in is paused.
- The server checks XP, coins and Premium, so people can't give themselves free stuff.
- Each person's bots are private. Only they can see them.

## Run it on your computer

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
OWNER_USERNAME=yourname npm start
```

Open http://localhost:3000, create an account with the username you set in `OWNER_USERNAME`, and you're the owner.

## Put it online with Railway

An adult needs to do this part: Railway needs an account with a payment card. The cheapest plan costs about 5 dollars a month.

1. Put this folder in a GitHub repository.
2. In Railway, choose **New Project → Deploy from GitHub repo** and pick the repository.
3. Add a **Volume** to the service and set its mount path to `/data`. This is where the database lives, so it isn't lost when the server restarts.
4. Under **Variables**, add:

| Variable | Value |
|---|---|
| `OWNER_USERNAME` | The username of the owner account |
| `DATA_DIR` | `/data` |
| `NODE_ENV` | `production` |
| `ADSENSE_CLIENT` | Optional, see Google ads below |
| `SITE_URL` | Your website link, for example `https://botforge.up.railway.app` |
| `OFFICIAL_BOT_TOKEN` | Optional. The token of the official BotForge bot (see below) |
| `MAX_RUNNING_BOTS` | Optional. How many bots can run at once (default 50) |
| `RUN_BOTS` | Optional. Set to `0` to turn bot hosting off |
| `TOKEN_KEY` | Optional. 64 hex characters used to lock bot tokens. If you leave it out, the server makes one and keeps it in `/data/secret.key`. Don't lose it, or every bot must be connected again |

5. Under **Settings → Networking**, press **Generate Domain** to get a free link, or connect your own domain.
6. Open the link, create the owner account (same username as `OWNER_USERNAME`), then go to **Admin → Claim owner**.

## Google ads (optional)

1. An adult, 18 or older, applies for Google AdSense with the site's own domain.
2. When Google approves the site, copy the publisher id (it looks like `ca-pub-1234567890123456`).
3. Add it as the `ADSENSE_CLIENT` variable in Railway.

The site then loads Google's ad script, serves `/ads.txt`, and shows a Google ad inside the "Watch a sponsor" window.

Google has strict rules for sites that children use. Read the AdSense policies before applying.

## Backups

All data is in one file: `botforge.db` in the `DATA_DIR` folder. Download a copy of it from time to time.

## Running bots

In the builder, **Connect to Discord** asks for the bot's token. The server locks it with AES-256 encryption, logs the bot into Discord and keeps it online. Changes in the builder reach the bot within about 20 seconds.

Each bot owner needs to turn on **Server Members Intent** and **Message Content Intent** for their bot in the Discord Developer Portal.

Systems that already work on Discord:

- Custom commands, ping, help and rules
- Welcome and goodbye messages, auto roles
- Moderation: ban, kick, mute (10-minute time out), unmute, clear, plus a mod log
- Leveling, with level-up messages and rank
- Economy: daily, balance and pay
- Polls, 8-ball, dice and coinflip
- Avatar, user info and server info
- Tickets: a button opens a private channel, with Claim, Close and a saved transcript
- Anti-spam, anti-link and anti-raid
- Suggestions and starboard
- Auto responder

Prefix commands like `!help` and slash commands like `/help` both work. Free bots show "⚡ Powered by BotForge", and Premium removes it.

The other systems can be set up in the builder, but they don't do anything on Discord yet.

Every running bot uses some of the server's memory. About 50 small bots fit on Railway's cheapest plan.

## Your own BotForge Discord server

Only the owner can use this. It runs a separate official bot.

1. In the Discord Developer Portal, make a new application just for BotForge, add a bot, and copy its token.
2. Turn on **Server Members Intent** and **Message Content Intent**.
3. In Railway, add `OFFICIAL_BOT_TOKEN` (the token) and `SITE_URL` (your website link), then restart.
4. On the website, open **👑 Admin → 🏠 Discord server** and press **Add the official bot to your server**. It asks for Administrator, because it creates roles and channels.
5. Press **🏗 Build server**.

The build creates:

- **Roles:** Owner, Staff, Creator, Premium, Linked and Giveaway pings
- **Channels:** welcome, rules, announcements, website (with your link and a button), updates, giveaways, codes, level-ups, general, show-your-bot, ideas, link-account, support, bug reports and a voice hangout
- **An invite link,** which the website shows as "Join the BotForge Discord"

It's safe to press Build again. It only adds what's missing and refreshes its messages.

The official bot also runs BotForge's own systems in your server: tickets (the button is in #support), moderation with a mod log, anti-spam, anti-link, anti-raid, suggestions in #ideas, polls and fun commands. The build adds a hidden 🛡 STAFF area with mod-log, ticket-logs and staff-chat. Give your helpers the 🛡 Staff role.

From the same tab you can start **giveaways** (the bot picks winners by itself), **drop codes** into #codes, and post **announcements**.

**XP for chatting:**

- Members link their account in ⚙ Profile settings → **Link Discord** → **Get code**, then type `/link CODE` in the server.
- Each message gives +5 XP and +1 coin on the website. One message a minute counts, up to 300 XP a day.
- Linked members get the Premium, Creator and Owner roles by themselves.

## Not done yet

- **The rest of the systems on Discord.** They can be added one by one in `runner.js`.
- **Password reset by email.** If someone forgets their password, the owner can't see it. The account would need a new one.

## Creator video rewards
Approved creators send video links (YouTube, TikTok, Instagram, Twitch) from the Creators page. The owner approves them in Admin → Creators. 7 days later the views are checked:
- YouTube: checked by itself if `YOUTUBE_API_KEY` is set in Railway (a YouTube Data API v3 key from Google Cloud). Otherwise the owner types the views.
- Other sites: the owner types the views.

Under 500 views gets nothing. Tiers: 500 → 1,000 coins + 500 XP · 1,000 → 2,000 + 1,000 · 5,000 → 5,000 + 2,500 + 7 days Premium · 10,000 → 10,000 + 5,000 + 30 days · 50,000 → 25,000 + 10,000 + 30 days · 100,000 → 50,000 + 20,000 + 90 days.
