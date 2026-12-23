// Server settings: logs, welcome, auto role, suggestions, automod. Plus the events that use them.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('./storage');
const { sendLog, ok, err } = require('./util');
const welcomeCard = require('./welcomecard');
const license = require('./license');

const E = MessageFlags.Ephemeral;
const onOff = (o, name, desc) => o.addBooleanOption(x => x.setName(name).setDescription(desc));

const commands = [
  new SlashCommandBuilder().setName('settings').setDescription('Server settings').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('view').setDescription('Show all settings'))
    .addSubcommand(s => s.setName('logs').setDescription('Log channels')
      .addChannelOption(o => o.setName('channel').setDescription('General log channel (messages, joins)').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addChannelOption(o => o.setName('mod_channel').setDescription('Separate channel for moderation actions (optional)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('welcome').setDescription('Welcome message')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption(o => o.setName('message').setDescription('The text. You can use {user} {server} {count}').setMaxLength(1000)))
    .addSubcommand(s => s.setName('welcome-image').setDescription('The picture in the welcome message')
      .addStringOption(o => o.setName('picture').setDescription('What the picture shows').setRequired(true)
        .addChoices(...welcomeCard.CHOICES.map(c => ({ name: c.label, value: c.value }))))
      .addAttachmentOption(o => o.setName('file').setDescription('Your own picture (PNG, JPG or WebP). 1024x400 fits best')))
    .addSubcommand(s => s.setName('welcome-test').setDescription('Send the welcome message now, as if you just joined'))
    .addSubcommand(s => s.setName('goodbye').setDescription('Message when someone leaves')
      .addChannelOption(o => o.setName('channel').setDescription('Channel (empty = off)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('autorole').setDescription('Role every new member gets automatically')
      .addRoleOption(o => o.setName('role').setDescription('Role (empty = off)')))
    .addSubcommand(s => s.setName('suggestions').setDescription('Channel for /suggest')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => {
      s.setName('automod').setDescription('Automatic message filter');
      onOff(s, 'invites', 'Delete invites to other servers');
      onOff(s, 'links', 'Delete all links');
      onOff(s, 'caps', 'Delete long ALL CAPS messages');
      onOff(s, 'spam', '5 minute timeout for more than 5 messages in 5 seconds');
      s.addStringOption(o => o.setName('bad_words').setDescription('Bad words separated by commas. "-" clears the list'));
      return s;
    }),
].map(c => c.toJSON());

const ch = id => (id ? `<#${id}>` : 'Not set');
const yes = b => (b ? '✅' : '❌');
const imageLabel = s => welcomeCard.CHOICES.find(c => c.value === (s.welcomeImage || 'off')).label;

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const s = store.settings(interaction.guildId);
  const o = interaction.options;

  if (sub === 'view') {
    const a = s.automod;
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('⚙️ Server Settings').addFields(
      { name: 'Logs', value: `General: ${ch(s.logChannelId)}\nModeration: ${ch(s.modLogChannelId || s.logChannelId)}`, inline: true },
      { name: 'Welcome', value: `${ch(s.welcomeChannelId)}\n${s.welcomeMessage || 'Default message'}\nPicture: ${imageLabel(s)}`, inline: true },
      { name: 'Goodbye', value: ch(s.goodbyeChannelId), inline: true },
      { name: 'Auto role', value: s.autoRoleId ? `<@&${s.autoRoleId}>` : 'Not set', inline: true },
      { name: 'Suggestions', value: ch(s.suggestChannelId), inline: true },
      { name: 'AutoMod', value: `${yes(a.invites)} invites · ${yes(a.links)} links · ${yes(a.caps)} caps · ${yes(a.spam)} spam\nBad words: ${a.badWords.length ? a.badWords.join(', ') : 'none'}` },
    )] });
  }
  if (sub === 'welcome-image') return welcomeImage(interaction, s);
  if (sub === 'welcome-test') return welcomeTest(interaction, s);
  if (sub === 'logs') {
    s.logChannelId = o.getChannel('channel').id;
    s.modLogChannelId = o.getChannel('mod_channel')?.id || null;
  }
  if (sub === 'welcome') {
    s.welcomeChannelId = o.getChannel('channel').id;
    s.welcomeMessage = o.getString('message') || null;
  }
  if (sub === 'goodbye') s.goodbyeChannelId = o.getChannel('channel')?.id || null;
  if (sub === 'autorole') s.autoRoleId = o.getRole('role')?.id || null;
  if (sub === 'suggestions') s.suggestChannelId = o.getChannel('channel').id;
  if (sub === 'automod') {
    for (const k of ['invites', 'links', 'caps', 'spam']) if (o.getBoolean(k) !== null) s.automod[k] = o.getBoolean(k);
    const words = o.getString('bad_words');
    if (words === '-') s.automod.badWords = [];
    else if (words) s.automod.badWords = words.split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
  }
  store.save();
  return interaction.reply({ flags: E, embeds: [ok('✅ Saved. See everything with `/settings view`')] });
}

// Save the choice and show the manager how the welcome message looks now
async function welcomeImage(interaction, s) {
  const mode = interaction.options.getString('picture'), file = interaction.options.getAttachment('file');
  await interaction.deferReply({ flags: E });
  if (file && !welcomeCard.isOwn(mode)) return interaction.editReply({ embeds: [err('To use your file, pick one of the **My picture** options.')] });
  if (file) {
    const problem = await welcomeCard.saveOwn(interaction.guildId, file);
    if (problem) return interaction.editReply({ embeds: [err(problem)] });
  } else if (welcomeCard.isOwn(mode) && !welcomeCard.hasOwn(interaction.guildId)) {
    return interaction.editReply({ embeds: [err('Add your picture in the **file** option.')] });
  }
  s.welcomeImage = mode;
  store.save();
  const notes = [`✅ Saved: **${imageLabel(s)}**. This is how it looks:`];
  if (s.welcomeOff) notes.push('⚠️ The welcome message is off in this server.');
  else if (!s.welcomeChannelId) notes.push('⚠️ Pick a welcome channel too, with `/settings welcome`.');
  const { embeds, files } = await welcomeMessage(interaction.member);
  return interaction.editReply({ content: notes.join('\n'), embeds, files });
}

// Post the real welcome message in the real channel, for the manager who asks
async function welcomeTest(interaction, s) {
  await interaction.deferReply({ flags: E });
  const reply = embed => interaction.editReply({ embeds: [embed] });
  if (!license.has(interaction.guild, 'welcome')) return reply(err('The Welcome system is off in this server.'));
  if (s.welcomeOff) return reply(err('The welcome message is off in this server.'));
  const channel = interaction.guild.channels.cache.get(s.welcomeChannelId);
  if (!channel) return reply(err('Pick a welcome channel first, with `/settings welcome`.'));
  try {
    const sent = await channel.send(await welcomeMessage(interaction.member));
    return reply(ok(`✅ Sent to ${channel}: ${sent.url}\nNew members get the same message.`));
  } catch (e) {
    console.error('Welcome test failed:', e.message);
    return reply(err(`I could not send it to ${channel}. Give me **View Channel**, **Send Messages**, **Embed Links** and **Attach Files** there.`));
  }
}

// ---------- Events ----------
function fillTemplate(text, member) {
  return text.replaceAll('{user}', `${member}`).replaceAll('{server}', member.guild.name).replaceAll('{count}', String(member.guild.memberCount));
}

async function welcomeMessage(member) {
  const s = store.settings(member.guild.id);
  const embed = new EmbedBuilder().setColor(0x5865f2).setTitle(`👋 Welcome to ${member.guild.name}!`)
    .setDescription(fillTemplate(s.welcomeMessage || 'Glad to have you here! Read the rules and have fun.', member))
    .setThumbnail(member.user.displayAvatarURL()).setFooter({ text: `You are member #${member.guild.memberCount}` });
  const files = await welcomeCard.decorate(member, embed);
  return { content: `${member}`, embeds: [embed], files };
}

// returns true if it handled the welcome message (so the default one is skipped)
async function onMemberAdd(member, use = { welcome: true, logs: true }) {
  const s = store.settings(member.guild.id);
  if (use.welcome && s.autoRoleId) await member.roles.add(s.autoRoleId, 'auto role').catch(() => {});
  if (use.logs) await sendLog(member.guild, new EmbedBuilder().setColor(0x2ecc71).setTitle('📥 Member joined')
    .setDescription(`${member} (${member.user.tag})\nAccount created <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`)
    .setThumbnail(member.user.displayAvatarURL()).setTimestamp(), 'general');
  if (s.welcomeOff) return true;
  if (!use.welcome || !s.welcomeChannelId) return false;
  const ch = member.guild.channels.cache.get(s.welcomeChannelId);
  if (!ch) return false;
  await ch.send(await welcomeMessage(member)).catch(e => console.error('Welcome message failed:', e.message));
  return true;
}

async function onMemberRemove(member, use = { welcome: true, logs: true }) {
  const s = store.settings(member.guild.id);
  if (use.logs) await sendLog(member.guild, new EmbedBuilder().setColor(0xe74c3c).setTitle('📤 Member left')
    .setDescription(`${member.user.tag} (${member.id})`).setTimestamp(), 'general');
  if (!use.welcome || !s.goodbyeChannelId) return;
  const ch = member.guild.channels.cache.get(s.goodbyeChannelId);
  if (ch) await ch.send(`👋 **${member.user.tag}** left the server. We are now ${member.guild.memberCount}.`).catch(() => {});
}

async function onMessageDelete(msg) {
  if (!msg.guild || msg.author?.bot || !msg.content) return;
  await sendLog(msg.guild, new EmbedBuilder().setColor(0xe74c3c).setTitle('🗑️ Message deleted')
    .setDescription(`**${msg.author}** in ${msg.channel}\n${msg.content.slice(0, 1800)}`).setTimestamp(), 'general');
}

async function onMessageUpdate(before, after) {
  if (!after.guild || after.author?.bot || !before.content || before.content === after.content) return;
  await sendLog(after.guild, new EmbedBuilder().setColor(0xf1c40f).setTitle('✏️ Message edited')
    .setDescription(`**${after.author}** in ${after.channel} · [Jump](${after.url})`)
    .addFields({ name: 'Before', value: before.content.slice(0, 1000) }, { name: 'After', value: (after.content || '-').slice(0, 1000) })
    .setTimestamp(), 'general');
}

// ---------- AutoMod ----------
const recent = new Map(); // guild:user -> timestamps

async function onMessage(msg) {
  if (!msg.guild || msg.author.bot || !msg.member) return false;
  if (msg.member.permissions.has(P.ManageMessages)) return false; // staff is not filtered
  const a = store.settings(msg.guild.id).automod;
  const text = msg.content || '';
  const lower = text.toLowerCase();
  let why = null;

  if (a.invites && /(discord\.gg|discord(app)?\.com\/invite)\/\S+/i.test(text)) why = 'Invites to other servers are not allowed';
  else if (a.links && /https?:\/\/\S+/i.test(text)) why = 'Links are not allowed here';
  else if (a.badWords.length && a.badWords.some(w => lower.includes(w))) why = 'That word is not allowed';
  else if (a.caps && text.length >= 15) {
    const letters = text.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.7) why = 'Too many capital letters';
  }

  if (why) {
    await msg.delete().catch(() => {});
    const warn = await msg.channel.send(`${msg.author} ⚠️ ${why}.`).catch(() => null);
    if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
    await sendLog(msg.guild, new EmbedBuilder().setColor(0xe67e22).setTitle('🤖 AutoMod')
      .setDescription(`${msg.author} in ${msg.channel}: ${why}\n${text.slice(0, 1500)}`).setTimestamp());
    return true;
  }

  if (a.spam) {
    const key = `${msg.guild.id}:${msg.author.id}`;
    const now = Date.now();
    const list = (recent.get(key) || []).filter(t => now - t < 5000);
    list.push(now);
    recent.set(key, list);
    if (list.length > 5 && msg.member.moderatable) {
      recent.delete(key);
      await msg.member.timeout(5 * 6e4, 'Spam').catch(() => {});
      await msg.channel.send(`🔇 ${msg.author} was timed out for 5 minutes for spamming.`).catch(() => {});
      await sendLog(msg.guild, new EmbedBuilder().setColor(0xe67e22).setTitle('🤖 Spam').setDescription(`${msg.author} was timed out for 5 minutes.`).setTimestamp());
    }
  }
}

module.exports = { commands, handleCommand, onMemberAdd, onMemberRemove, onMessage, onMessageDelete, onMessageUpdate };
