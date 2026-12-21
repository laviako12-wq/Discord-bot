# בוט דיסקורד אחד: בניית שרת, טיקטים והגרלות

## פקודות
| מערכת | פקודות |
|---|---|
| 🏗️ בניית שרת | `/setup` תבנית (גיימינג, קהילה, לימודים, בסיסי) + הגדרות: `server_name`, `verification`, `self_roles`, `tickets`, `giveaways`, `forms`, `automod`, `delete_old` ⚠️, `accent_color` |
| ⚙️ הגדרות | `/settings view` · `logs` · `welcome` (אפשר `{user}` `{server}` `{count}`) · `goodbye` · `autorole` · `suggestions` · `automod` (הזמנות, קישורים, אותיות גדולות, ספאם, מילים אסורות) |
| 🔨 מודרציה | `/warn` (3 אזהרות = השתקה לשעה) · `/warnings` · `/clearwarns` · `/timeout` · `/untimeout` · `/kick` · `/ban` · `/unban` · `/clear` · `/slowmode` · `/lock` · `/unlock` |
| 🎫 טיקטים | `/ticket-setup` · `/ticket add` · `/ticket remove` · `/ticket close` |
| 📝 טפסים | `/form create` (עד 5 שאלות מופרדות ב-`|`) · `/form panel` · `/form list` · `/form delete`. ההגשות מגיעות לערוץ של הצוות עם כפתורי אשר/דחה, והמגיש מקבל הודעה בפרטי |
| 🎉 הגרלות | `/giveaway start` · `end` · `reroll` · `list` |
| ✨ עוד | `/suggest` (הצעה עם הצבעה ושרשור דיון) · `/poll` · `/announce` · `/serverinfo` · `/userinfo` · `/help` |

**לוגים אוטומטיים** בערוץ הלוגים: כל פעולת מודרציה, סינון אוטומטי, הודעות שנמחקו או נערכו, מי הצטרף ומי עזב, וטיקטים שנסגרו עם תמליל.

## יצירת הבוט בפורטל של דיסקורד
1. https://discord.com/developers/applications ← **New Application**
2. **Bot** ← **Reset Token** ← להעתיק את הטוקן. לא לשתף אותו בשום מקום ציבורי.
3. באותו עמוד, תחת **Privileged Gateway Intents**, להדליק **Server Members Intent** וגם **Message Content Intent**, ולשמור.
4. **OAuth2** ← **URL Generator** ← לסמן `bot` ו-`applications.commands` ← בהרשאות לסמן **Administrator** ← לפתוח את הקישור ולבחור שרת.
5. בהגדרות השרת ← **Roles**, לגרור את הרול של הבוט הכי למעלה.

## הרצה במחשב
```bash
npm install
DISCORD_TOKEN=הטוקן npm start
```

## Railway (24/7)
- משתנה `DISCORD_TOKEN`
- Volume שמחובר ל-`/data` ומשתנה `DATA_DIR=/data`, כדי שטיקטים והגרלות יישמרו אחרי עדכון
- פקודת הפעלה: `npm start`

את התבניות, השמות והחוקים אפשר לשנות ב-`src/templates.js`.
