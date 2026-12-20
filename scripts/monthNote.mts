/**
 * The AI's note on ONE closed month of ONE account, through the local development server: the same code as the cron.
 *
 *   npm run month-note -- <email> <yyyy-mm>                  # dry run: the jolts and the headline, no model, no write
 *   npm run month-note -- <email> <yyyy-mm> --yes            # SPENDS: calls the model (and the web for a market month), writes the note
 *   npm run month-note -- <email> <yyyy-mm> --yes --replace  # writes it again over an existing note
 *   npm run month-note -- <email> <yyyy-mm> --yes --replace --remove  # and takes it away when the month reads no jolt any more
 *   npm run month-note -- <email> <yyyy-mm> --yes --real     # the write on a database that is not the emulators': refused without
 *   npm run month-note -- <email> <yyyy-mm> --port=3100      # the local server's port, 3000 when absent
 *
 * It speaks to `localhost` and to no other host, on purpose: the route's POST answers a development server only
 * (`npm run dev`, `npm run dev:emulator`), so a 404 «Not found» means the target is a build. CRON_SECRET comes from `.env.local`.
 * `npm run dev` reads and writes the database `.env.local` names; `dev:emulator` the emulators.
 */
type AnyRecord = Record<string, unknown>;

const args = process.argv.slice(2);
const [email, period] = args.filter((arg) => !arg.startsWith('--'));
const confirmed = args.includes('--yes');
const replace = args.includes('--replace');
const remove = args.includes('--remove');
const real = args.includes('--real');
const port = args.find((arg) => arg.startsWith('--port='))?.slice('--port='.length) ?? '3000';

async function main() {
  const unknown = args.filter((arg) => arg.startsWith('--') && arg !== '--yes' && arg !== '--replace' && arg !== '--remove' && arg !== '--real' && !arg.startsWith('--port='));
  if (!email || !period || unknown.length > 0) throw new Error(`${unknown.length > 0 ? `unknown option: ${unknown.join(', ')}\n` : ''}usage: npm run month-note -- <email> <yyyy-mm> [--yes] [--replace] [--remove] [--real] [--port=3000]`);
  // The port is part of the host typed by hand: digits only, so that nothing can turn it into another host.
  if (!/^\d{1,5}$/.test(port)) throw new Error(`not a port: ${port}`);
  const nextEnvModule = (await import('@next/env')) as { default?: { loadEnvConfig(dir: string): unknown }; loadEnvConfig?(dir: string): unknown };
  (nextEnvModule.default ?? nextEnvModule).loadEnvConfig!(process.cwd());
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error('CRON_SECRET missing from .env.local');

  const target = `http://localhost:${port}`;
  console.info(`target: ${target}`);
  console.info(`month: ${period}`);
  const response = await fetch(`${target}/api/cron/month-notes`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, period, dryRun: !confirmed, replace, remove, real }),
  });
  const answer = (await response.json().catch(() => ({}))) as AnyRecord;
  if (!response.ok) throw new Error(`${response.status}: ${String(answer.error ?? 'no answer')}`);

  console.info(`database: ${String(answer.database)}`);
  console.info(`outcome: ${String(answer.outcome)}${answer.skipped ? ` (month not read: ${String(answer.skipped)})` : ''}`);
  console.info(`headline: ${String(answer.headline ?? '—')}`);
  if (answer.also) console.info(`also: ${String(answer.also)}`);
  for (const shock of answer.shocks as { kind: string; amount: number }[]) console.info(`${shock.kind} ${shock.amount}  ${JSON.stringify(shock)}`);
  if (answer.text) console.info(`text: ${String(answer.text)}`);
  if (answer.marketFact) console.info(`marketFact: ${JSON.stringify(answer.marketFact)}`);
  if (answer.outcome === 'no-snapshot') console.info('the month has no snapshot to read: nothing written or taken away.');
  if (answer.outcome === 'quiet') console.info('no jolt in this month: no note to write. A note written earlier is named, and left, by --yes --replace.');
  if (answer.outcome === 'retry') console.info('a request to the model failed, or its answer did not pass the checks: nothing written, the note is as it was.');
  if (answer.outcome === 'removed') console.info('the month reads no jolt any more: its old note was taken away (kept in the store, shown nowhere).');
  if (answer.outcome === 'stale') console.info('the month reads no jolt any more, and its old note is as it was: a row was corrected, or an instrument it spoke of is gone. Add --remove to take the note away.');
  if (answer.outcome === 'dry') console.info('dry run: no model called, nothing written. Re-run with --yes (a probe that spends).');
}

// The code is set, never `process.exit`: on Windows it cuts `fetch`'s closing socket and the shell reads 127.
try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
