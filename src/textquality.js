// Checks if form answers are real answers or spam (keyboard mashing, repeated letters, copy paste...).
// Returns a score from 0 to 100 and the problems found.

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
const JUNK = /\b(asdf|qwer|zxcv|hjkl|lorem|ipsum|blah|test(ing)?|idk|nothing|none|no|yes|ok|lol|xd)\b/i;

function isKeyboardRun(word) {
  if (word.length < 5) return false;
  return KEYBOARD_ROWS.some(row => { for (let i = 0; i + 4 <= word.length; i++) if (row.includes(word.slice(i, i + 4))) return true; return false; });
}

// Latin words of 6+ letters with no vowel look like mashing ("sdfghj"). Hebrew/other scripts are skipped.
const noVowels = w => /^[a-z]{6,}$/.test(w) && !/[aeiouy]/.test(w);

function checkAnswer(text, question) {
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  const problems = [];
  let penalty = 0;
  const letters = lower.replace(/[^\p{L}\p{N}]/gu, '');
  const words = lower.split(/\s+/).filter(Boolean);

  if (letters.length < 3) { problems.push('almost empty'); penalty += 60; }
  if (/(.)\1{4,}/u.test(lower)) { problems.push('the same letter many times'); penalty += 30; }
  if (letters.length >= 8 && new Set(letters).size / letters.length < 0.25) { problems.push('very few different letters'); penalty += 30; }
  if (words.length >= 4) {
    const counts = {};
    for (const w of words) counts[w] = (counts[w] || 0) + 1;
    if (Math.max(...Object.values(counts)) / words.length > 0.5) { problems.push('the same word again and again'); penalty += 30; }
  }
  const mash = words.filter(w => isKeyboardRun(w) || noVowels(w) || w.length > 25);
  if (mash.length && mash.length / Math.max(1, words.length) >= 0.3) { problems.push('looks like random keys'); penalty += 40; }
  if (words.length <= 2 && JUNK.test(lower)) { problems.push('not a real answer'); penalty += 35; }
  if (question && lower.replace(/[^\p{L}\p{N}]/gu, '') === String(question).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')) { problems.push('copied the question'); penalty += 50; }
  return { penalty: Math.min(100, penalty), problems };
}

function checkForm(answers, questions = []) {
  const per = answers.map((a, i) => checkAnswer(a, questions[i]));
  let score = 100 - 1.3 * per.reduce((s, x) => s + x.penalty, 0) / Math.max(1, answers.length);
  if (per.filter(x => x.problems.length).length > answers.length / 2) score -= 20;
  const notes = [];
  per.forEach((x, i) => { if (x.problems.length) notes.push(`Q${i + 1}: ${x.problems.join(', ')}`); });
  const cleaned = answers.map(a => String(a || '').trim().toLowerCase());
  if (answers.length >= 2 && new Set(cleaned).size === 1) { score -= 40; notes.push('every answer is the same'); }
  const totalLen = cleaned.join('').length;
  if (answers.length >= 3 && totalLen < answers.length * 6) { score -= 20; notes.push('answers are very short'); }
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, notes, verdict: score >= 70 ? 'good' : score >= 40 ? 'low' : 'spam' };
}

module.exports = { checkForm, checkAnswer };
