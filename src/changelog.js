// What's new in PixelBot. When the bot starts, it posts every entry it hasn't posted yet in the updates room,
// and in every server that follows it. Add new entries at the end and never change an old id.
// Write for server owners: what they can do now and which command to use. English, up to 3500 characters.
module.exports = [
  {
    id: '2026-12-23-welcome-picture',
    title: 'Welcome pictures',
    text: [
      'The welcome message can now show a big picture when someone joins.',
      '',
      '🖼️ **Pick the picture:** `/settings welcome-image`. Use the member\'s profile picture, your server\'s picture, or your own design.',
      '🌐 **Or use the website:** open your server in the dashboard, go to **Welcome** and press **Upload a picture**.',
      '🧪 **Try it:** `/settings welcome-test` sends the welcome message as if you just joined.',
    ].join('\n'),
  },
  {
    id: '2026-12-23-status-room',
    title: 'Live bot status',
    text: 'The status room in the support server now shows if PixelBot is online or getting an update. The message updates by itself, so check there first when the bot does not answer.',
  },
  {
    id: '2026-12-24-site-languages',
    title: 'The website speaks 21 languages',
    text: 'Pick your language with the 🌐 button at the top of the website. It opens in the language of your browser when we have it. The dashboard and the bot itself are still in English.',
  },
];
