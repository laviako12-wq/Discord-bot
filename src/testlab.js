// Test Lab: a template for the bot owner with one channel per system, a guide in each channel
// and a checklist, to test every system step by step.
const { EmbedBuilder } = require('discord.js');
const { SYSTEMS, KEYS } = require('./systems');

const GROUPS = [
  ['🏗️ Core', ['builder', 'tickets', 'giveaways', 'forms', 'welcome', 'automod']],
  ['🛡️ Moderation & Safety', ['moderation', 'antiraid', 'reports', 'modmail', 'massrole', 'temproles', 'staff', 'cleanchat', 'linkguard', 'autoslowmode', 'stickyroles']],
  ['💬 Community', ['utility', 'levels', 'starboard', 'counting', 'wordchain', 'birthdays', 'invites', 'afk', 'confessions', 'tags', 'reputation', 'social', 'activity', 'quests', 'achievements', 'streaks', 'goals', 'highlight', 'qotd', 'chatrevive']],
  ['🎮 Games & Economy', ['games', 'economy', 'casino', 'pets', 'fishing', 'wordle', 'shop']],
  ['🧰 Roles & Tools', ['buttonroles', 'reactionroles', 'colorroles', 'autoresponder', 'reminders', 'embeds', 'sticky', 'scheduler', 'channeltools', 'youtube', 'bump', 'serverstats', 'tempvoice']],
  ['🚓 ER:LC', ['erlc']],
];

function groups() {
  const used = new Set(GROUPS.flatMap(g => g[1]));
  const rest = KEYS.filter(k => !used.has(k));
  return [...GROUPS.map(([n, keys]) => [n, keys.filter(k => SYSTEMS[k])]), ...(rest.length ? [['🧩 Other', rest]] : [])];
}

const slug = k => SYSTEMS[k].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const channelName = k => `${SYSTEMS[k].emoji}・${slug(k)}`;

// Short test steps for each system
const TIPS = {
  quests: ['Run `/quest` → **View**, do one quest here, then `/quest` → **Claim**'],
  achievements: ['Send a message, then `/achievements` → **View** should show 💬 First Words'],
  streaks: ['Open `/config` → Chat Streaks and pick this channel for milestones'],
  goals: ['`/goal` → **Create** here, send 5 messages, wait up to 5 minutes'],
  highlight: ['`/highlight` → **Add** with one account, say "test" here with another account'],
  qotd: ['`/config` → Question of the Day → pick this channel → Post one now'],
  chatrevive: ['`/config` → Chat Revive → pick this channel and 15 quiet minutes'],
  linkguard: ['Post `dlscord-gift.com/x` with a non admin account: it is deleted'],
  autoslowmode: ['`/config` → Auto Slowmode on, then send 15 messages in 20 seconds'],
  stickyroles: ['Give a test account a role, have it leave and rejoin: the role comes back'],
  builder: ['Run `/setup` → **Update server** and check missing channels come back', 'Delete a channel, run `/setup` → **Update server** again'],
  tickets: ['Press the button in the open ticket channel', 'Claim and close the ticket, check the transcript in logs'],
  giveaways: ['`/giveaway` → **Start**', 'Press Join, wait 1 minute, then `/giveaway` → **Reroll**'],
  forms: ['Fill the staff application in the apply channel', 'Accept it in the applications channel'],
  welcome: ['`/settings welcome` to set a message', '`/settings welcome-image` to pick a picture and see a preview', '`/settings welcome-test` to send the welcome as if you just joined', 'Invite an alt account and see the welcome'],
  automod: ['Send a Discord invite link, it should be deleted', 'Edit and delete a message, check the logs'],
  moderation: ['`/mod` → **Warn** an alt, then `/mod` → **Warnings**', '`/mod` → **Timeout**, `/mod` → **Clear**, `/mod` → **Lock** and `/mod` → **Unlock** this channel'],
  antiraid: ['`/antiraid` → **Status**', '`/antiraid` → **Lockdown** then `/antiraid` → **Unlock**', 'Mention someone and delete it fast (ghost ping)'],
  reports: ['`/report` → **Setup**', '`/report` → **User** an alt and press the buttons'],
  modmail: ['`/modmail` → **Setup**', 'DM the bot from an alt, answer in the thread, `/modmail` → **Close**'],
  massrole: ['Make a test role, `/massrole` → **Massrole**', 'Then remove it again'],
  temproles: ['`/temprole` → **Give**', 'Wait 2 minutes, the role is removed'],
  staff: ['`/staff` → **Panel** and press the buttons', '`/staff` → **Infract**, `/staff` → **Promote**, `/staff` → **Request**'],
  cleanchat: ['Write a swear word 3 times from an alt: warnings 1/3, 2/3, then Restricted', 'Check the review card buttons, `/cleanchat` → **Appeal** from the alt, `/cleanchat` → **Trust**'],
  utility: ['`/utility` → **Poll**, `/utility` → **Suggest**, `/utility` → **Serverinfo**, `/utility` → **Userinfo**'],
  levels: ['Chat a few messages (1 XP per minute), then `/levels` → **Rank** and `/levels` → **Levels**'],
  starboard: ['This channel is the starboard', 'React ⭐ to a message in another channel (needs 1 other person, or lower it with `/starboard` → **Setup**)'],
  counting: ['This channel is set up: type 1, 2, 3...', 'Type twice in a row to see the reset'],
  wordchain: ['This channel is set up: write apple, then egg...'],
  birthdays: ['`/birthday` → **Setup**', '`/birthday` → **Set** with today\'s date, wait up to 30 minutes'],
  invites: ['`/invites` → **Setup**', 'Invite an alt with your own link, then `/invites` → **Check**'],
  afk: ['`/afk` → **Afk**, then have someone mention you'],
  confessions: ['This channel is set up: press Confess or `/confess` → **Confess**'],
  tags: ['`/tag` → **Create**, then `/tag` → **Show**'],
  reputation: ['`/rep` → **Give** to an alt, `/rep` → **Leaderboard**'],
  social: ['`/social` → **Action**, `/social` → **Marry**, `/social` → **Profile**'],
  activity: ['Chat a bit, then `/activity` → **Server** and `/activity` → **Top**'],
  games: ['`/games` → **Rps**, `/games` → **Tictactoe**, `/games` → **Trivia**, `/games` → **Guess**, `/games` → **Slots**'],
  economy: ['`/economy` → **Daily**, `/economy` → **Work**, `/economy` → **Balance**, `/economy` → **Item add**, `/economy` → **Store**'],
  casino: ['`/economy` → **Daily** first, then `/casino` → **Blackjack** and `/casino` → **Roulette**'],
  pets: ['`/pet` → **Adopt**, `/pet` → **Feed**, `/pet` → **Play**, `/pet` → **View**'],
  fishing: ['`/fish` → **Cast** a few times, `/fish` → **Bag**, `/fish` → **Sell**'],
  wordle: ['`/wordle` → **Start**, then `/wordle` → **Guess**'],
  shop: ['`/shop` → **Add**, `/shop` → **Panel**, buy something and test the order channel'],
  buttonroles: ['`/rolepanel` → **Rolepanel** with a test role, press the button'],
  reactionroles: ['Send a message, `/reactionrole` → **Add** with its ID, react to it'],
  colorroles: ['`/color` → **Pick**, then `/color` → **Remove**'],
  autoresponder: ['`/autoresponse` → **Add**, then type hello'],
  reminders: ['`/remind` → **Remind**'],
  embeds: ['`/embed` → **Create**, fill the form', '`/embed` → **Say**'],
  sticky: ['`/sticky` → **Set**, then chat and see it move down'],
  scheduler: ['`/schedule` → **Add**'],
  channeltools: ['`/channeltools` → **Autothread**, send a message', '`/channeltools` → **Autodelete**'],
  youtube: ['`/youtube` → **Add**'],
  bump: ['`/bumpreminder` → **Setup**, then use Disboard `/bump` here'],
  serverstats: ['`/stats` → **Setup**, check the stats channels at the top'],
  tempvoice: ['`/voice` → **Setup**, join "Join to Create", then `/voice` → **Name**'],
  erlc: ['`/erlc` → **Connect** with your server key', '`/erlc` → **Status**, `/erlc` → **Players**, `/erlc` → **Vote**'],
};

function guide(key, active, allCommands) {
  const s = SYSTEMS[key];
  const mh = require('./menus').helpLines(key);
  const cmds = mh ? [mh] : s.commands.map(n => {
    const c = allCommands.find(x => x.name === n);
    const subs = (c?.options || []).filter(o => o.type === 1);
    return subs.length ? `**/${n}** ${subs.map(o => `\`${o.name}\``).join(' ')}` : `**/${n}**${c ? ` · ${c.description}` : ''}`;
  });
  return new EmbedBuilder().setColor(active ? 0x2ecc71 : 0xe74c3c).setTitle(`🧪 Test: ${s.emoji} ${s.name}`)
    .setDescription(`${s.desc}\n\n${active ? '✅ **Active in this server**' : '❌ **Not active here.** Turn it on with `/owner panel`.'}`)
    .addFields(
      { name: 'Commands', value: (cmds.join('\n') || 'Works automatically.').slice(0, 1024) },
      { name: 'How to test', value: (TIPS[key] || ['Run each command above']).map((t, n) => `${n + 1}. ${t}`).join('\n').slice(0, 1024) },
    )
    .setFooter({ text: `System key: ${key} · price ${s.price}` });
}

// The checklist: every system, where to test it and whether it is active
function checklist(channels, has) {
  return groups().map(([name, keys], n) => new EmbedBuilder().setColor(0x5865f2)
    .setTitle(n === 0 ? `📋 Test checklist · ${KEYS.length} systems` : null)
    .setDescription(`**${name}**\n${keys.map(k => `${has(k) ? '✅' : '❌'} ${SYSTEMS[k].emoji} ${SYSTEMS[k].name} · ${channels[k] ? `<#${channels[k]}>` : 'no channel'}`).join('\n')}`))
    .concat(new EmbedBuilder().setColor(0x95a5a6).setDescription('✅ active · ❌ not active (turn on with `/owner panel`).\nEach channel has a guide with the commands and test steps. Rebuild with `/setup` → **Update server**.'))
    .slice(0, 10);
}

module.exports = { groups, channelName, guide, checklist };
