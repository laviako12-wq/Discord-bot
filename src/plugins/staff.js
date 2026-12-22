// Staff management: shifts (on duty / break / off duty), infractions, promotions and leave of absence.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const store = require('../storage');
const { parseDuration } = require('../giveaways');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).staff ||= {
  shiftChannelId: null, infractionsChannelId: null, promotionsChannelId: null, loaChannelId: null,
  staffRoleId: null, dutyRoleId: null, loaRoleId: null, shifts: {}, infractions: [], nextId: 1, loas: [], weekStart: Date.now(),
});
const userShift = (c, id) => (c.shifts[id] ||= { on: null, breakAt: null, total: 0, week: 0, count: 0 });

const dur = ms => {
  const m = Math.floor(ms / 6e4), h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
};
const live = s => (s.on ? Date.now() - s.on - (s.breakAt ? Date.now() - s.breakAt : 0) : 0);

const INFRACTIONS = { warning: '⚠️ Warning', strike: '❌ Strike', suspension: '⏸️ Suspension', demotion: '⬇️ Demotion', termination: '⛔ Termination', notice: '📝 Notice' };

const commands = [
  new SlashCommandBuilder().setName('shift').setDescription('Staff shifts')
    .addSubcommand(s => s.setName('start').setDescription('Go on duty'))
    .addSubcommand(s => s.setName('break').setDescription('Start or end a break'))
    .addSubcommand(s => s.setName('end').setDescription('Go off duty'))
    .addSubcommand(s => s.setName('status').setDescription('Shift time').addUserOption(o => o.setName('user').setDescription('Staff member')))
    .addSubcommand(s => s.setName('active').setDescription('Who is on duty now'))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Most shift time this week'))
    .addSubcommand(s => s.setName('panel').setDescription('Post a shift panel with buttons (admins)'))
    .addSubcommand(s => s.setName('reset').setDescription('Start a new week: reset weekly times (admins)')),
  new SlashCommandBuilder().setName('staff').setDescription('Staff management settings').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('config').setDescription('Channels and roles')
      .addRoleOption(o => o.setName('staff_role').setDescription('Who can use shifts and LOA'))
      .addRoleOption(o => o.setName('duty_role').setDescription('Given while on duty'))
      .addRoleOption(o => o.setName('loa_role').setDescription('Given while on leave'))
      .addChannelOption(o => o.setName('shift_channel').setDescription('Shift logs').addChannelTypes(ChannelType.GuildText))
      .addChannelOption(o => o.setName('infractions_channel').setDescription('Infractions').addChannelTypes(ChannelType.GuildText))
      .addChannelOption(o => o.setName('promotions_channel').setDescription('Promotions').addChannelTypes(ChannelType.GuildText))
      .addChannelOption(o => o.setName('loa_channel').setDescription('Leave requests (staff approve here)').addChannelTypes(ChannelType.GuildText))),
  new SlashCommandBuilder().setName('infract').setDescription('Give a staff member an infraction').setDefaultMemberPermissions(P.ManageRoles)
    .addUserOption(o => o.setName('user').setDescription('Staff member').setRequired(true))
    .addStringOption(o => o.setName('type').setDescription('Type').setRequired(true).addChoices(...Object.entries(INFRACTIONS).map(([value, name]) => ({ name, value }))))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('infractions').setDescription('Infraction history').setDefaultMemberPermissions(P.ManageRoles)
    .addSubcommand(s => s.setName('view').setDescription('Infractions of a member').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove an infraction by ID').addIntegerOption(o => o.setName('id').setDescription('Infraction ID').setRequired(true))),
  new SlashCommandBuilder().setName('promote').setDescription('Promote a staff member').setDefaultMemberPermissions(P.ManageRoles)
    .addUserOption(o => o.setName('user').setDescription('Staff member').setRequired(true))
    .addRoleOption(o => o.setName('new_role').setDescription('New rank').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(500))
    .addRoleOption(o => o.setName('old_role').setDescription('Old rank to remove (optional)')),
  new SlashCommandBuilder().setName('loa').setDescription('Leave of absence')
    .addSubcommand(s => s.setName('request').setDescription('Ask for time off')
      .addStringOption(o => o.setName('length').setDescription('How long, e.g. 3d, 1w = 7d').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('end').setDescription('Come back early'))
    .addSubcommand(s => s.setName('list').setDescription('Who is on leave')),
].map(c => c.toJSON());

const isStaff = (i, c) => i.memberPermissions.has(P.ManageGuild) || !c.staffRoleId || i.member.roles.cache.has(c.staffRoleId);

async function logTo(guild, channelId, payload) {
  const ch = channelId && guild.channels.cache.get(channelId);
  if (ch) return ch.send(payload).catch(() => null);
}

function shiftButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('staff:on').setLabel('Start shift').setEmoji('🟢').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('staff:break').setLabel('Break').setEmoji('🟡').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('staff:off').setLabel('End shift').setEmoji('🔴').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('staff:me').setLabel('My time').setEmoji('⏱️').setStyle(ButtonStyle.Primary),
  );
}

// Shared logic for the slash command and the buttons. Returns the reply text.
async function shiftAction(interaction, action) {
  const c = cfg(interaction.guildId);
  if (!isStaff(interaction, c)) return 'Only staff can use shifts.';
  const s = userShift(c, interaction.user.id);
  const m = interaction.member;
  const color = { on: 0x2ecc71, break: 0xf1c40f, back: 0x2ecc71, off: 0xe74c3c };
  const log = (kind, text) => logTo(interaction.guild, c.shiftChannelId, { embeds: [new EmbedBuilder().setColor(color[kind]).setAuthor({ name: m.displayName, iconURL: interaction.user.displayAvatarURL() }).setDescription(text).setTimestamp()] });
  if (action === 'on') {
    if (s.on) return `You are already on duty (since <t:${Math.floor(s.on / 1000)}:R>).`;
    s.on = Date.now(); s.breakAt = null; store.save();
    if (c.dutyRoleId) await m.roles.add(c.dutyRoleId).catch(() => {});
    await log('on', `🟢 ${m} started a shift.`);
    return '🟢 You are on duty. Good luck!';
  }
  if (action === 'break') {
    if (!s.on) return 'You are not on duty.';
    if (s.breakAt) {
      s.on += Date.now() - s.breakAt; s.breakAt = null; store.save();
      await log('back', `🟢 ${m} is back from break.`);
      return '🟢 Break over, back on duty.';
    }
    s.breakAt = Date.now(); store.save();
    await log('break', `🟡 ${m} is on break.`);
    return '🟡 You are on break. Press Break again to come back.';
  }
  if (action === 'off') {
    if (!s.on) return 'You are not on duty.';
    const t = live(s);
    s.total += t; s.week += t; s.count++; s.on = null; s.breakAt = null; store.save();
    if (c.dutyRoleId) await m.roles.remove(c.dutyRoleId).catch(() => {});
    await log('off', `🔴 ${m} ended a shift · **${dur(t)}** · this week **${dur(s.week)}**`);
    return `🔴 Shift ended: **${dur(t)}**. This week: **${dur(s.week)}**.`;
  }
  return statusText(c, interaction.user.id);
}

function statusText(c, uid) {
  const s = userShift(c, uid);
  return `⏱️ <@${uid}>\n${s.on ? `${s.breakAt ? '🟡 On break' : '🟢 On duty'} · current shift **${dur(live(s))}**` : '🔴 Off duty'}\nThis week: **${dur(s.week + live(s))}** · All time: **${dur(s.total + live(s))}** · Shifts: **${s.count}**`;
}

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  const guild = interaction.guild;
  const name = interaction.commandName;
  const sub = interaction.options.getSubcommand(false);

  if (name === 'shift') {
    if (['start', 'break', 'end'].includes(sub)) return interaction.reply({ flags: E, content: await shiftAction(interaction, { start: 'on', break: 'break', end: 'off' }[sub]) });
    if (sub === 'status') return interaction.reply({ flags: E, content: statusText(c, (interaction.options.getUser('user') || interaction.user).id), allowedMentions: { parse: [] } });
    if (sub === 'active') {
      const on = Object.entries(c.shifts).filter(([, s]) => s.on);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle(`🟢 On duty (${on.length})`)
        .setDescription(on.map(([u, s]) => `<@${u}> · ${s.breakAt ? '🟡 break' : dur(live(s))}`).join('\n') || 'Nobody is on duty.')], allowedMentions: { parse: [] } });
    }
    if (sub === 'leaderboard') {
      const top = Object.entries(c.shifts).map(([u, s]) => [u, s.week + live(s)]).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).slice(0, 15);
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 Shift leaderboard (this week)')
        .setDescription(top.map(([u, t], i) => `**${i + 1}.** <@${u}> · ${dur(t)}`).join('\n') || 'No shifts this week yet.')
        .setFooter({ text: `Week started ${new Date(c.weekStart).toDateString()}` })], allowedMentions: { parse: [] } });
    }
    if (!interaction.memberPermissions.has(P.ManageGuild)) return interaction.reply({ flags: E, content: 'You need Manage Server for that.' });
    if (sub === 'panel') {
      await interaction.channel.send({ embeds: [panelEmbed()], components: [shiftButtons()] });
      return interaction.reply({ flags: E, content: '✅ Shift panel posted.' });
    }
    // reset week
    const top = Object.entries(c.shifts).map(([u, s]) => [u, s.week + live(s)]).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).slice(0, 15);
    await logTo(guild, c.shiftChannelId, { embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('📊 Weekly shift report')
      .setDescription(top.map(([u, t], i) => `**${i + 1}.** <@${u}> · ${dur(t)}`).join('\n') || 'No shifts this week.')], allowedMentions: { parse: [] } });
    for (const s of Object.values(c.shifts)) { s.week = 0; if (s.on && !s.breakAt) { s.total += live(s); s.on = Date.now(); } }
    c.weekStart = Date.now(); store.save();
    return interaction.reply({ flags: E, content: '🔄 New week started. Weekly times are reset (all time totals are kept).' });
  }

  if (name === 'staff') {
    const o = interaction.options;
    const map = { staff_role: 'staffRoleId', duty_role: 'dutyRoleId', loa_role: 'loaRoleId', shift_channel: 'shiftChannelId', infractions_channel: 'infractionsChannelId', promotions_channel: 'promotionsChannelId', loa_channel: 'loaChannelId' };
    for (const [opt, key] of Object.entries(map)) { const v = opt.endsWith('role') ? o.getRole(opt) : o.getChannel(opt); if (v) c[key] = v.id; }
    store.save();
    const show = (k, role) => (c[k] ? (role ? `<@&${c[k]}>` : `<#${c[k]}>`) : 'not set');
    return interaction.reply({ flags: E, content: `👮 Staff role: ${show('staffRoleId', 1)}\n🟢 Duty role: ${show('dutyRoleId', 1)}\n🏖️ LOA role: ${show('loaRoleId', 1)}\n⏱️ Shifts: ${show('shiftChannelId')}\n⚠️ Infractions: ${show('infractionsChannelId')}\n📈 Promotions: ${show('promotionsChannelId')}\n📨 LOA requests: ${show('loaChannelId')}` });
  }

  if (name === 'infract') {
    const user = interaction.options.getUser('user'), type = interaction.options.getString('type'), reason = interaction.options.getString('reason');
    const inf = { id: c.nextId++, userId: user.id, type, reason, by: interaction.user.id, at: Date.now() };
    c.infractions.push(inf); store.save();
    const e = new EmbedBuilder().setColor(0xe74c3c).setTitle(`${INFRACTIONS[type]} · #${inf.id}`)
      .addFields({ name: 'Staff member', value: `${user}`, inline: true }, { name: 'Issued by', value: `${interaction.user}`, inline: true }, { name: 'Reason', value: reason })
      .setThumbnail(user.displayAvatarURL()).setTimestamp();
    await logTo(guild, c.infractionsChannelId, { content: `${user}`, embeds: [e] });
    await user.send({ content: `You received an infraction in **${guild.name}**.`, embeds: [e] }).catch(() => {});
    if (type === 'termination') {
      const m = await guild.members.fetch(user.id).catch(() => null);
      if (m && c.staffRoleId) await m.roles.remove(c.staffRoleId).catch(() => {});
    }
    return interaction.reply({ flags: E, content: `✅ Infraction #${inf.id} given to ${user}.${c.infractionsChannelId ? '' : ' Tip: set a channel with `/staff` → **Config**.'}` });
  }

  if (name === 'infractions') {
    if (sub === 'remove') {
      const id = interaction.options.getInteger('id');
      const before = c.infractions.length;
      c.infractions = c.infractions.filter(x => x.id !== id); store.save();
      return interaction.reply({ flags: E, content: before === c.infractions.length ? 'No infraction with that ID.' : `🗑️ Infraction #${id} removed.` });
    }
    const user = interaction.options.getUser('user');
    const list = c.infractions.filter(x => x.userId === user.id).slice(-20).reverse();
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle(`📋 ${user.username}'s infractions (${list.length})`)
      .setDescription(list.map(x => `**#${x.id}** ${INFRACTIONS[x.type]} · <t:${Math.floor(x.at / 1000)}:d> · by <@${x.by}>\n${x.reason}`).join('\n\n') || 'Clean record ✅')] });
  }

  if (name === 'promote') {
    const user = interaction.options.getUser('user'), role = interaction.options.getRole('new_role'), old = interaction.options.getRole('old_role');
    const m = await guild.members.fetch(user.id).catch(() => null);
    if (!m) return interaction.reply({ flags: E, content: 'That user is not in the server.' });
    if (role.position >= guild.members.me.roles.highest.position) return interaction.reply({ flags: E, content: '❌ That role is above my role. Move my role higher in Server Settings → Roles.' });
    await m.roles.add(role);
    if (old) await m.roles.remove(old).catch(() => {});
    const e = new EmbedBuilder().setColor(0x2ecc71).setTitle('📈 Staff Promotion')
      .setDescription(`Congratulations ${user}! 🎉`)
      .addFields({ name: 'New rank', value: `${role}`, inline: true }, ...(old ? [{ name: 'Old rank', value: `${old}`, inline: true }] : []), { name: 'Promoted by', value: `${interaction.user}`, inline: true },
        ...(interaction.options.getString('reason') ? [{ name: 'Reason', value: interaction.options.getString('reason') }] : []))
      .setThumbnail(user.displayAvatarURL()).setTimestamp();
    await logTo(guild, c.promotionsChannelId, { content: `${user}`, embeds: [e] });
    await user.send({ content: `You were promoted in **${guild.name}**!`, embeds: [e] }).catch(() => {});
    return interaction.reply({ flags: E, content: `✅ ${user} promoted to ${role}.` });
  }

  if (name === 'loa') {
    if (sub === 'list') {
      const now = Date.now();
      const on = c.loas.filter(l => l.status === 'approved' && l.until > now);
      return interaction.reply({ flags: E, content: on.map(l => `🏖️ <@${l.userId}> until <t:${Math.floor(l.until / 1000)}:D> · ${l.reason}`).join('\n') || 'Nobody is on leave.' });
    }
    if (!isStaff(interaction, c)) return interaction.reply({ flags: E, content: 'Only staff can use LOA.' });
    if (sub === 'end') {
      const l = c.loas.find(x => x.userId === interaction.user.id && x.status === 'approved' && x.until > Date.now());
      if (!l) return interaction.reply({ flags: E, content: 'You are not on leave.' });
      await endLoa(guild, c, l, 'ended early');
      return interaction.reply({ flags: E, content: '👋 Welcome back! Your leave is over.' });
    }
    const ms = parseDuration(interaction.options.getString('length').replace(/(\d+)w/g, (_, n) => `${n * 7}d`));
    if (!ms || ms > 180 * 864e5) return interaction.reply({ flags: E, content: 'Invalid length. Examples: 3d, 2w, 12h (max 180 days).' });
    if (!c.loaChannelId) return interaction.reply({ flags: E, content: 'LOA requests are not set up. Ask an admin to run `/staff` → **Config**.' });
    const l = { id: c.nextId++, userId: interaction.user.id, reason: interaction.options.getString('reason'), ms, status: 'pending', at: Date.now() };
    c.loas.push(l); store.save();
    await logTo(guild, c.loaChannelId, {
      embeds: [new EmbedBuilder().setColor(0x3498db).setTitle(`🏖️ LOA request #${l.id}`).addFields(
        { name: 'Staff member', value: `${interaction.user}`, inline: true }, { name: 'Length', value: ms >= 864e5 ? `${Math.round(ms / 864e5)} days` : dur(ms), inline: true }, { name: 'Reason', value: l.reason }).setTimestamp()],
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`staff:loa:yes:${l.id}`).setLabel('Approve').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`staff:loa:no:${l.id}`).setLabel('Deny').setStyle(ButtonStyle.Danger))],
    });
    return interaction.reply({ flags: E, content: '📨 Your LOA request was sent. You will get a DM when it is answered.' });
  }
}

async function endLoa(guild, c, l, why) {
  l.status = 'ended'; store.save();
  const m = await guild.members.fetch(l.userId).catch(() => null);
  if (m && c.loaRoleId) await m.roles.remove(c.loaRoleId).catch(() => {});
  await logTo(guild, c.loaChannelId, { content: `🏖️ <@${l.userId}>'s leave ${why}.`, allowedMentions: { parse: [] } });
}

const panelEmbed = () => new EmbedBuilder().setColor(0x5865f2).setTitle('⏱️ Staff Shifts')
  .setDescription('🟢 **Start shift** when you begin moderating\n🟡 **Break** to pause (press again to come back)\n🔴 **End shift** when you are done\n⏱️ **My time** to see your hours\n\nShift time is tracked weekly. See the top staff with `/staff` → **Leaderboard**.');

async function handleButton(interaction) {
  const [, action, answer, id] = interaction.customId.split(':');
  if (action === 'loa') {
    if (!interaction.memberPermissions.has(P.ManageRoles)) return interaction.reply({ flags: E, content: 'Only staff managers can answer LOA requests.' });
    const c = cfg(interaction.guildId);
    const l = c.loas.find(x => x.id === Number(id));
    if (!l || l.status !== 'pending') return interaction.reply({ flags: E, content: 'This request was already answered.' });
    const ok = answer === 'yes';
    l.status = ok ? 'approved' : 'denied';
    if (ok) l.until = Date.now() + l.ms;
    store.save();
    if (ok && c.loaRoleId) await interaction.guild.members.fetch(l.userId).then(m => m.roles.add(c.loaRoleId)).catch(() => {});
    await interaction.client.users.fetch(l.userId).then(u => u.send(ok
      ? `✅ Your leave in **${interaction.guild.name}** was approved until <t:${Math.floor(l.until / 1000)}:F>.`
      : `❌ Your leave request in **${interaction.guild.name}** was denied.`)).catch(() => {});
    const e = EmbedBuilder.from(interaction.message.embeds[0]).setColor(ok ? 0x2ecc71 : 0xe74c3c)
      .addFields({ name: ok ? '✅ Approved' : '❌ Denied', value: `by ${interaction.user}${ok ? ` · until <t:${Math.floor(l.until / 1000)}:D>` : ''}` });
    return interaction.update({ embeds: [e], components: [] });
  }
  const text = await shiftAction(interaction, action === 'me' ? 'me' : action);
  return interaction.reply({ flags: E, content: text, allowedMentions: { parse: [] } });
}

// End approved leaves when their time is up
function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const c = store.db.guilds[g.id]?.staff;
      if (!c) continue;
      for (const l of c.loas.filter(x => x.status === 'approved' && x.until <= Date.now())) await endLoa(g, c, l, 'is over');
    }
  }, 5 * 6e4);
}

module.exports = {
  key: 'staff',
  system: { name: 'Staff Management', emoji: '👮', price: 5, desc: 'Staff shifts with on duty / break buttons and weekly leaderboard, infractions, promotions and leave of absence requests.', commands: ['shift', 'staff', 'infract', 'infractions', 'promote', 'loa'], buttons: ['staff'] },
  commands, handleCommand, handleButton, start, cfg, panelEmbed, shiftButtons,
};
