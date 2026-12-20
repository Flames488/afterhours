export function parseApproved400QuestionText(source) {
  if (typeof source !== 'string') {
    return { valid: false, questions: [], error: 'The approved question source must be text.' };
  }
  const byNumber = new Map();
  const seenText = new Set();

  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^([0-9]+)\.\s*(.+)$/);
    if (!match) continue;
    const number = Number(match[1]);
    if (!Number.isInteger(number) || number < 1 || number > 400) continue;
    const text = match[2].trim();
    if (!text) return { valid: false, questions: [], error: `Question ${number} is empty.` };
    if (text.length > 1000) return { valid: false, questions: [], error: `Question ${number} exceeds 1000 characters.` };
    if (byNumber.has(number)) return { valid: false, questions: [], error: `Question ${number} appears more than once.` };
    if (seenText.has(text)) return { valid: false, questions: [], error: `Duplicate question text found at question ${number}.` };
    byNumber.set(number, text);
    seenText.add(text);
  }

  if (byNumber.size !== 400) {
    const missing = [];
    for (let number = 1; number <= 400; number += 1) {
      if (!byNumber.has(number)) missing.push(number);
    }
    const preview = missing.length <= 20 ? missing.join(', ') : `${missing.slice(0, 20).join(', ')}, ...`;
    return {
      valid: false,
      questions: [],
      error: `Expected exactly 400 contiguous numbered questions; missing or invalid entries: ${preview}.`,
    };
  }

  return {
    valid: true,
    questions: Array.from({ length: 400 }, (_, index) => ({ number: index + 1, text: byNumber.get(index + 1) })),
    error: '',
  };
}

export function normalizeApproved400QuestionText(source) {
  if (typeof source !== 'string') {
    return { valid: false, questions: [], error: 'The approved question source must be text.' };
  }
  const seenText = new Set();
  const questions = [];

  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^([0-9]+)\.\s*(.+)$/);
    if (!match) continue;
    const text = match[2].trim();
    if (!text || text.length > 1000 || seenText.has(text)) continue;
    seenText.add(text);
    questions.push({ number: questions.length + 1, text });
  }

  if (questions.length < 400) {
    return {
      valid: false,
      questions: [],
      error: `The supplied collection contains only ${questions.length} distinct question texts; at least 400 are required.`,
    };
  }
  return { valid: true, questions: questions.slice(0, 400), error: '' };
}
