import { readFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const cases = JSON.parse(await readFile('tests/asr-fixtures.json', 'utf8'));
await mkdir('/tmp/pocket-asr-fixtures', { recursive: true });
for (const item of cases) execFileSync('say', ['-v', { en: 'Samantha', zh: 'Tingting', es: 'Mónica' }[item.lang], '-r', '150', '-o', `/tmp/pocket-asr-fixtures/${item.id}.wav`, '--data-format=LEI16@16000', item.text]);
console.log(`Generated ${cases.length} synthetic speech samples. These are not a human-accent benchmark.`);
