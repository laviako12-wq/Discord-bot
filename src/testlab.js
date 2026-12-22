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
  quests: ['Run `/quest view`, do one quest here, then `/quest claim`'],
  achievements: ['Send a message, then `/achievements view` should show 💬 First Words'],
  streaks: ['Open `/config` → Chat Streaks and pick this channel for milestones'],
  goals: ['`/goal create type:Messages target:5` here, send 5 messages, wait up to 5 minutes'],
  highlight: ['`/highlight add word:test` with one account, say "test" here with another account'],
  qotd: ['`/config` → Question of the Day → pick this channel → Post one now'],
  chatrevive: ['`/config` → Chat Revive → pick this channel and 15 quiet minutes'],
  linkguard: ['Post `dlscord-gift.com/x` with a non admin account: it is deleted'],
  autoslowmode: ['`/config` → Auto Slowmode on, then send 15 messages in 20 seconds'],
  stickyroles: ['Give a test account a role, have it leave and rejoin: the role comes back'],
  builder: ['Run `/update-server` and check missing channels come back', 'Delete a channel, run `/update-server` again'],
  tickets: ['Press the button in the open ticket channel', 'Claim and close the ticket, check the transcript in logs'],
  giveaways: ['`/giveaway start prize:Test duration:1m`', 'Press Join, wait 1 minute, then `/giveaway reroll`'],
  forms: ['Fill the staff application in the apply channel', 'Accept it in the applications channel'],
  welcome: ['`/settings welcome` to set a message', 'Invite an alt account and see the welcome'],
  automod: ['Send a Discord invite link, it should be deleted', 'Edit and delete a message, check the logs'],
  moderation: ['`/warn` an alt, then `/warnings`', '`/timeout`, `/clear 5`, `/lock` and `/unlock` this channel'],
  antiraid: ['`/antiraid status`', '`/antiraid lockdown` then `/antiraid unlock`', 'Mention someone and delete it fast (ghost ping)'],
  reports: ['`/report setup channel:#this`', '`/report user` an alt and press the buttons'],
  modmail: ['`/modmail setup channel:#this`', 'DM the bot from an alt, answer in the thread, `/modmail close`'],
  massrole: ['Make a test role, `/massrole action:Give role:@test`', 'Then remove it again'],
  temproles: ['`/temprole give user:@you role:@test time:2m`', 'Wait 2 minutes, the role is removed'],
  staff: ['`/shift panel` and press the buttons', '`/infract`, `/promote`, `/loa request length:1d`'],
  cleanchat: ['Write a swear word 3 times from an alt: warnings 1/3, 2/3, then Restricted', 'Check the review card buttons, `/appeal` from the alt, `/trust`'],
  utility: ['`/poll`, `/suggest`, `/serverinfo`, `/userinfo`'],
  levels: ['Chat a few messages (1 XP per minute), then `/rank` and `/levels`'],
  starboard: ['This channel is the starboard', 'React ⭐ to a message in another channel (needs 1 other person, or lower it with `/starboard setup stars:1`)'],
  counting: ['This channel is set up: type 1, 2, 3...', 'Type twice in a row to see the reset'],
  wordchain: ['This channel is set up: write apple, then egg...'],
  birthdays: ['`/birthday setup channel:#this`', '`/birthday set` with today\'s date, wait up to 30 minutes'],
  invites: ['`/invites setup channel:#this`', 'Invite an alt with your own link, then `/invites check`'],
  afk: ['`/afk reason:test`, then have someone mention you'],
  confessions: ['This channel is set up: press Confess or `/confess`'],
  tags: ['`/tag create name:rules text:Be nice`, then `/tag show rules`'],
  reputation: ['`/rep give` to an alt, `/rep leaderboard`'],
  social: ['`/social action type:hug`, `/social marry`, `/social profile`'],
  activity: ['Chat a bit, then `/activity server` and `/activity top`'],
  games: ['`/rps`, `/tictactoe`, `/trivia`, `/guess`, `/slots`'],
  economy: ['`/daily`, `/work`, `/balance`, `/eco item-add`, `/eco store`'],
  casino: ['`/daily` first, then `/casino blackjack bet:50` and `/casino roulette`'],
  pets: ['`/pet adopt`, `/pet feed`, `/pet play`, `/pet view`'],
  fishing: ['`/fish cast` a few times, `/fish bag`, `/fish sell`'],
  wordle: ['`/wordle start`, then `/wordle guess`'],
  shop: ['`/shop add`, `/shop panel`, buy something and test the order channel'],
  buttonroles: ['`/rolepanel` with a test role, press the button'],
  reactionroles: ['Send a message, `/reactionrole add` with its ID, react to it'],
  colorroles: ['`/color pick color:blue`, then `/color remove`'],
  autoresponder: ['`/autoresponse add trigger:hello response:Hi {user}!`, then type hello'],
  reminders: ['`/remind in:1m text:test`'],
  embeds: ['`/embed create`, fill the form', '`/say text:hello`'],
  sticky: ['`/sticky set message:Read the rules`, then chat and see it move down'],
  scheduler: ['`/schedule add channel:#this message:test in:1m`'],
  channeltools: ['`/channeltools autothread channel:#this on:true`, send a message', '`/channeltools autodelete channel:#this after:30s`'],
  youtube: ['`/youtube add channel:https://youtube.com/@YouTube post_in:#this`'],
  bump: ['`/bumpreminder setup`, then use Disboard `/bump` here'],
  serverstats: ['`/stats setup`, check the stats channels at the top'],
  tempvoice: ['`/tempvoice setup`, join "Join to Create", then `/voice name`'],
  erlc: ['`/erlc connect key:...` with your server key', '`/erlc status`, `/erlc players`, `/session vote`'],
};

function guide(key, active, allCommands) {
  const s = SYSTEMS[key];
  const cmds = s.commands.map(n => {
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
    .concat(new EmbedBuilder().setColor(0x95a5a6).setDescription('✅ active · ❌ not active (turn on with `/owner panel`).\nEach channel has a guide with the commands and test steps. Rebuild with `/update-server`.'))
    .slice(0, 10);
}

module.exports = { groups, channelName, guide, checklist };
