import { readFile, writeFile } from 'node:fs/promises';
import { normalizeApproved400QuestionText, parseApproved400QuestionText } from '../src/lib/questionBankImporter.js';

const inputPath = process.argv[2];
const outputPath = process.argv[3] || 'src/data/questions400.json';

if (!inputPath) {
  console.error('Usage: node scripts/import-400-questions.mjs <approved-questions.txt> [output.json]');
  process.exit(1);
}

const source = await readFile(inputPath, 'utf8');
let parsed = parseApproved400QuestionText(source);
if (!parsed.valid) parsed = normalizeApproved400QuestionText(source);
if (!parsed.valid) {
  console.error(`${parsed.error} No output was written.`);
  process.exit(1);
}

await writeFile(
  outputPath,
  `${JSON.stringify({ version: 1, questions: parsed.questions }, null, 2)}\n`,
  'utf8',
);

console.log(`Imported ${parsed.questions.length} approved questions into ${outputPath}.`);
