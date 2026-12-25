/**
 * Reports which environment values are present. Never prints a value.
 * Run: npm run db:check
 */
import { readFileSync, existsSync } from 'node:fs';

const files = ['.env.local', '.env'];
const found = new Map();

for (const file of files) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, rawValue] = match;
    const value = rawValue.replace(/^["']|["']$/g, '');
    if (value.length > 0 && !found.has(key)) found.set(key, value);
  }
}

const checks = [
  ['NEXT_PUBLIC_SUPABASE_URL', 'Supabase project URL', true],
  ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'Supabase anon key', true],
  ['SUPABASE_SERVICE_ROLE_KEY', 'Supabase service role key (server only)', false],
  ['GEMINI_API_KEY', 'Gemini key', false],
  ['OPENAI_API_KEY', 'OpenAI key', false],
  ['ANTHROPIC_API_KEY', 'Anthropic key', false],
  ['OPENROUTER_API_KEY', 'OpenRouter key', false],
];

let requiredMissing = 0;

for (const [key, label, required] of checks) {
  const present = found.has(key) && !found.get(key).includes('your-');
  if (required && !present) requiredMissing += 1;
  const state = present ? 'set' : required ? 'MISSING' : 'not set';
  console.info(`${state.padEnd(8)} ${label} (${key})`);
}

const aiKeys = ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY'].filter(
  (key) => found.has(key),
);

console.info('');
console.info(`AI providers ready: ${aiKeys.length === 0 ? 'none' : aiKeys.length}`);
if (aiKeys.length === 0) {
  console.info('AI routes will answer 503 until one provider key is set on the server.');
}

if (requiredMissing > 0) {
  console.error(`\n${requiredMissing} required value(s) missing. Sign-in and sync stay disabled.`);
  process.exitCode = 1;
} else {
  console.info('\nCore configuration looks present. Run the SQL migrations next if you have not.');
}
