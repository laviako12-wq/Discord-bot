// Birthdays: members save their birthday, the bot wishes them happy birthday and gives a role for the day.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const cfg = id => (store.guild(id).birthdays ||= { channelId: null, roleId: null, list: {}, wished: {} });

const commands = [
  new SlashCommandBuilder().setName('birthday').setDescription('Birthdays')
    .addSubcommand(s => s.setName('set').setDescription('Save your birthday')
      .addIntegerOption(o => o.setName('day').setDescription('Day').setRequired(true).setMinValue(1).setMaxValue(31))
      .addIntegerOption(o => o.setName('month').setDescription('Month').setRequired(true).addChoices(...MONTHS.map((m, i) => ({ name: m, value: i + 1 })))))
    .addSubcommand(s => s.setName('remove').setDescription('Remove your birthday'))
    .addSubcommand(s => s.setName('check').setDescription('See someone\'s birthday').addUserOption(o => o.setName('user').setDescription('User')))
    .addSubcommand(s => s.setName('upcoming').setDescription('Next birthdays in the server'))
    .addSubcommand(s => s.setName('setup').setDescription('Channel for birthday messages (staff)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role to give for the day (optional)'))),
].map(c => c.toJSON());

const fmtDate = b => `${b.day} ${MONTHS[b.month - 1]}`;
function daysUntil(b, now = new Date()) {
  const y = now.getUTCFullYear();
  let d = Date.UTC(y, b.month - 1, b.day);
  const today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
  if (d < today) d = Date.UTC(y + 1, b.month - 1, b.day);
  return Math.round((d - today) / 864e5);
}

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  const sub = interaction.options.getSubcommand();
  if (sub === 'set') {
    const day = interaction.options.getInteger('day'), month = interaction.options.getInteger('month');
    if (day > new Date(Date.UTC(2024, month, 0)).getUTCDate()) return interaction.reply({ flags: E, content: '❌ That date does not exist.' });
    c.list[interaction.user.id] = { day, month }; store.save();
    return interaction.reply({ flags: E, content: `🎂 Saved: **${fmtDate(c.list[interaction.user.id])}**.` });
  }
  if (sub === 'remove') { delete c.list[interaction.user.id]; store.save(); return interaction.reply({ flags: E, content: '🗑️ Birthday removed.' }); }
  if (sub === 'check') {
    const u = interaction.options.getUser('user') || interaction.user;
    const b = c.list[u.id];
    return interaction.reply({ flags: E, content: b ? `🎂 ${u} · **${fmtDate(b)}** (${daysUntil(b) === 0 ? 'today! 🎉' : `in ${daysUntil(b)} days`})` : `${u} has not saved a birthday. Use \`/birthday\` → **Set**.` });
  }
  if (sub === 'upcoming') {
    const next = Object.entries(c.list).sort((a, b) => daysUntil(a[1]) - daysUntil(b[1])).slice(0, 15);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xff73fa).setTitle('🎂 Upcoming birthdays')
      .setDescription(next.map(([u, b]) => `<@${u}> · ${fmtDate(b)} · ${daysUntil(b) === 0 ? '**today!** 🎉' : `in ${daysUntil(b)} days`}`).join('\n') || 'Nobody saved a birthday yet. Use `/birthday` → **Set**.')] });
  }
  if (!interaction.memberPermissions.has(P.ManageGuild)) return interaction.reply({ flags: E, content: 'You need Manage Server for that.' });
  c.channelId = interaction.options.getChannel('channel').id;
  c.roleId = interaction.options.getRole('role')?.id || null;
  store.save();
  return interaction.reply({ flags: E, content: `✅ Birthday messages go to <#${c.channelId}>${c.roleId ? ` and birthday people get <@&${c.roleId}> for the day` : ''}.` });
}

// Every 30 minutes: wish happy birthday (once per year) and take the role back the next day.
function start(client, enabled) {
  const tick = async () => {
    const now = new Date();
    const key = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const c = store.db.guilds[g.id]?.birthdays;
      if (!c?.channelId) continue;
      for (const [uid, b] of Object.entries(c.list)) {
        const isToday = b.day === now.getUTCDate() && b.month === now.getUTCMonth() + 1;
        if (isToday && c.wished[uid] !== key) {
          const member = await g.members.fetch(uid).catch(() => null);
          if (!member) continue;
          c.wished[uid] = key; store.save();
          const ch = g.channels.cache.get(c.channelId);
          await ch?.send({ content: `${member}`, embeds: [new EmbedBuilder().setColor(0xff73fa).setTitle('🎉 Happy Birthday!').setDescription(`Everyone wish ${member} a happy birthday! 🎂🎈`).setThumbnail(member.displayAvatarURL())] }).catch(() => {});
          if (c.roleId) await member.roles.add(c.roleId).catch(() => {});
        } else if (!isToday && c.roleId && c.wished[uid]) {
          const member = g.members.cache.get(uid);
          if (member?.roles.cache.has(c.roleId)) await member.roles.remove(c.roleId).catch(() => {});
        }
      }
    }
  };
  setTimeout(tick, 30000);
  setInterval(tick, 30 * 6e4);
}

module.exports = {
  key: 'birthdays',
  system: { name: 'Birthdays', emoji: '🎂', price: 2, desc: 'Members save their birthday. The bot wishes them in a channel and gives a birthday role for the day.', commands: ['birthday'], buttons: [] },
  commands, handleCommand, cfg, start,
};
