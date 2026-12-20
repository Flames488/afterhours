import { readFile, writeFile } from 'node:fs/promises';

const inputPath = process.argv[2];
const outputPath = process.argv[3] || 'src/data/questions400.json';

if (!inputPath) {
  console.error('Usage: node scripts/import-400-questions.mjs <approved-questions.txt> [output.json]');
  process.exit(1);
}

const source = await readFile(inputPath, 'utf8');
const seen = new Set();
const questions = [];

for (const line of source.split(/\r?\n/)) {
  const match = line.match(/^([0-9]+)\.\s*(.+)$/);
  if (!match) continue;
  const text = match[2].trim();
  if (!text || seen.has(text)) continue;
  seen.add(text);
  questions.push(text);
  if (questions.length === 400) break;
}

if (questions.length !== 400) {
  console.error(`Expected 400 distinct approved questions, found ${questions.length}. No output was written.`);
  process.exit(1);
}

await writeFile(
  outputPath,
  `${JSON.stringify({ version: 1, questions: questions.map((text, index) => ({ number: index + 1, text })) }, null, 2)}\n`,
  'utf8',
);

console.log(`Imported ${questions.length} approved questions into ${outputPath}.`);
