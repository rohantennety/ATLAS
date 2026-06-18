/**
 * Minimal zero-dependency test harness for Atlas pure-logic tests.
 *
 * Runs under the `tsx` binary (no Jest/Babel added to the Expo app, no new
 * production deps). Only imports framework-free modules (parsers, validators,
 * builders) — never React Native or Expo native modules.
 */

type TestFn = () => void;
interface TestCase { name: string; fn: TestFn; }

const cases: TestCase[] = [];
let currentSuite = '(root)';

export function suite(name: string): void {
  currentSuite = name;
}

export function test(name: string, fn: TestFn): void {
  cases.push({ name: `${currentSuite} › ${name}`, fn });
}

export function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

export function eq<T>(actual: T, expected: T, msg?: string): void {
  if (actual !== expected) {
    throw new Error(`${msg ?? 'eq'} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function includes(haystack: string, needle: string, msg?: string): void {
  if (!haystack.includes(needle)) {
    throw new Error(`${msg ?? 'includes'} — "${haystack}" does not contain "${needle}"`);
  }
}

export function notIncludes(haystack: string, needle: string, msg?: string): void {
  if (haystack.toLowerCase().includes(needle.toLowerCase())) {
    throw new Error(`${msg ?? 'notIncludes'} — "${haystack}" unexpectedly contains "${needle}"`);
  }
}

export function doesNotThrow(fn: () => void, msg?: string): void {
  try {
    fn();
  } catch (e) {
    throw new Error(`${msg ?? 'doesNotThrow'} — threw: ${(e as Error).message}`);
  }
}

export function runAll(): void {
  let pass = 0;
  const failures: string[] = [];

  for (const c of cases) {
    try {
      c.fn();
      pass++;
    } catch (e) {
      failures.push(`  ✗ ${c.name}\n      ${(e as Error).message}`);
    }
  }

  const fail = failures.length;
  console.log(`\nAtlas QA test suite: ${pass} passed, ${fail} failed (${cases.length} total)`);
  if (fail > 0) {
    console.log('\nFailures:\n' + failures.join('\n'));
    process.exit(1);
  }
  console.log('All tests passed.\n');
  process.exit(0);
}
