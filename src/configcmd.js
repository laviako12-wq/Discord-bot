// /config: one settings screen for systems. Pick a system, then change its settings with
// menus and buttons (no long commands). Each server only sees the systems it has.
// A plugin joins by exporting `settings`: { cfg(guildId), fields: [...] }.
// Field types: channel, channels, role, toggle, choice, number, text, action.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ChannelSelectMenuBuilder, RoleSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType,
} = require('discord.js');
const license = require('./license');
const store = require('./storage');

const E = MessageFlags.Ephemeral;
const list = () => require('./plugins').filter(p => p.settings);
const byKey = k => list().find(p => p.key === k);
const mine = guild => list().filter(p => license.has(guild, p.key));

const commands = [new SlashCommandBuilder().setName('config').setDescription('Settings screen for your systems').setDefaultMemberPermissions(P.ManageGuild).setDMPermission(false).toJSON()];

// Registered only when the server has at least one system with a settings screen
function forGuild(guild, json) { return mine(guild).length ? json : null; }

function show(f, v) {
  if (f.show) return f.show(v);
  if (f.type === 'channel') return v ? `<#${v}>` : '*not set*';
  if (f.type === 'channels') return v?.length ? v.map(x => `<#${x}>`).join(', ') : '*all*';
  if (f.type === 'role') return v ? `<@&${v}>` : '*none*';
  if (f.type === 'toggle') return v ? '✅ On' : '❌ Off';
  if (f.type === 'choice') return f.choices.find(c => c.value === v)?.label || String(v);
  if (f.type === 'text' && Array.isArray(v)) return v.length ? v.map(x => `\`${x}\``).join(', ') : '*none*';
  return v === null || v === undefined || v === '' ? '*not set*' : `**${v}**`;
}

function home(guild) {
  const ps = mine(guild);
  return {
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('⚙️ Settings')
      .setDescription(`Pick a system to change its settings.\n\n${ps.map(p => `${p.system.emoji} **${p.system.name}**`).join('\n')}`)],
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('cfg:pick').setPlaceholder('Choose a system')
      .addOptions(ps.slice(0, 25).map(p => ({ label: p.system.name, value: p.key, emoji: p.system.emoji, description: p.system.desc.slice(0, 100) }))))],
  };
}

function screen(guild, key, note) {
  const p = byKey(key), s = p.settings, c = s.cfg(guild.id);
  const fields = s.fields.filter(f => f.type !== 'action');
  const rows = [], buttons = [];
  for (const f of s.fields) {
    const id = `cfg:${key}:${f.id}`;
    if (f.type === 'channel' || f.type === 'channels') {
      rows.push(new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId(id).setPlaceholder(`${f.emoji || '#️⃣'} ${f.label} (empty = ${f.type === 'channels' ? 'all' : 'off'})`)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setMinValues(0).setMaxValues(f.type === 'channels' ? 10 : 1)));
    } else if (f.type === 'role') {
      rows.push(new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId(id).setPlaceholder(`${f.emoji || '🎭'} ${f.label} (empty = none)`).setMinValues(0).setMaxValues(1)));
    } else if (f.type === 'choice') {
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(`${f.emoji || '🔽'} ${f.label}`)
        .addOptions(f.choices.map(ch => ({ label: ch.label, value: ch.value, default: c[f.id] === ch.value })))));
    } else {
      const on = f.type === 'toggle' && c[f.id];
      buttons.push(new ButtonBuilder().setCustomId(id).setEmoji(f.emoji || (f.type === 'toggle' ? (on ? '✅' : '⬜') : '✏️'))
        .setLabel(f.type === 'toggle' ? `${f.label}: ${on ? 'on' : 'off'}` : f.label)
        .setStyle(f.type === 'toggle' ? (on ? ButtonStyle.Success : ButtonStyle.Secondary) : f.type === 'action' ? ButtonStyle.Primary : ButtonStyle.Secondary));
    }
  }
  buttons.push(new ButtonBuilder().setCustomId('cfg:home').setLabel('All systems').setEmoji('⬅️').setStyle(ButtonStyle.Secondary));
  for (let i = 0; i < buttons.length && rows.length < 5; i += 5) rows.push(new ActionRowBuilder().addComponents(buttons.slice(i, i + 5)));
  const status = s.status ? `\n${s.status(c, guild)}` : '';
  return {
    content: '',
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`${p.system.emoji} ${p.system.name} · settings`)
      .setDescription(`${p.system.desc.replace(/ Set up with \/config\.?/, '')}\n\n${fields.map(f => `${f.emoji || '•'} **${f.label}:** ${show(f, c[f.id])}`).join('\n')}${status}${note ? `\n\n${note}` : ''}`)
      .setFooter({ text: 'Changes save right away.' })],
    components: rows.slice(0, 5),
  };
}

async function handleCommand(i) {
  if (!mine(i.guild).length) return i.reply({ flags: E, content: 'No system here has a settings screen.' });
  return i.reply({ flags: E, ...home(i.guild) });
}

// Buttons, menus and modals that start with cfg:
async function handle(i) {
  if (!i.memberPermissions?.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });
  const [, key, fid] = i.customId.split(':');
  if (key === 'home') return i.update(home(i.guild));
  if (key === 'pick') return i.update(screen(i.guild, i.values[0]));
  const p = byKey(key);
  if (!p || !license.has(i.guild, key)) return i.reply({ flags: E, content: 'That system is not active in this server.' });
  const f = p.settings.fields.find(x => x.id === fid);
  const c = p.settings.cfg(i.guildId);
  let note = '';
  if (i.isModalSubmit()) {
    const raw = i.fields.getTextInputValue('v').trim();
    if (f.type === 'number') {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < (f.min ?? -Infinity) || n > (f.max ?? Infinity)) return i.reply({ flags: E, content: `❌ Enter a number from ${f.min} to ${f.max}.` });
      c[f.id] = Math.round(n);
    } else if (f.set) note = (await f.set(c, raw, i.guild)) || '';
    else c[f.id] = raw;
  } else if (f.type === 'number' || f.type === 'text' || f.modal) {
    return i.showModal(new ModalBuilder().setCustomId(i.customId).setTitle(f.label.slice(0, 45)).addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('v').setLabel((f.hint || f.label).slice(0, 45)).setStyle(f.long ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(true)
        .setMaxLength(f.type === 'number' ? 6 : 300).setValue(f.type === 'number' && c[f.id] !== undefined ? String(c[f.id]) : ''))));
  } else if (f.type === 'toggle') c[f.id] = !c[f.id];
  else if (f.type === 'channel' || f.type === 'role') c[f.id] = i.values[0] || null;
  else if (f.type === 'channels') c[f.id] = [...i.values];
  else if (f.type === 'choice') c[f.id] = i.values[0];
  else if (f.type === 'action') note = (await f.run(c, i.guild)) || '';
  if (f.after) await f.after(c, i.guild);
  store.save();
  return i.update(screen(i.guild, key, note));
}

module.exports = { commands, handleCommand, handle, forGuild, screen };
