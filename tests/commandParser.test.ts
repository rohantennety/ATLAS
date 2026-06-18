import { suite, test, eq } from './harness';
import { parseCommand } from '../src/services/commands/commandParser';
import { AtlasCommand } from '../src/services/commands/commandTypes';

suite('commandParser');

// ── Scanning controls ──────────────────────────────────────────────────────
const controls: Array<[string, AtlasCommand]> = [
  ['Start Atlas', AtlasCommand.START],
  ['Start scanning', AtlasCommand.START],
  ['Begin', AtlasCommand.START],
  ['Stop Atlas', AtlasCommand.STOP],
  ['Stop scanning', AtlasCommand.STOP],
  ['Pause', AtlasCommand.PAUSE],
  ['Resume', AtlasCommand.RESUME],
  ['Continue', AtlasCommand.RESUME],
];
for (const [input, intent] of controls) {
  test(`control: "${input}" → ${intent}`, () => eq(parseCommand(input).intent, intent));
}

// ── Scene questions ─────────────────────────────────────────────────────────
const scene: Array<[string, AtlasCommand]> = [
  ['What is ahead?', AtlasCommand.WHAT_IS_AHEAD],
  ['What is in front of me?', AtlasCommand.WHAT_IS_AHEAD],
  ['What do you see?', AtlasCommand.WHAT_IS_AHEAD],
  ['Describe this area', AtlasCommand.DESCRIBE_AREA],
  ['Describe the room', AtlasCommand.DESCRIBE_AREA],
  ['Where is the clearer path?', AtlasCommand.CLEARER_PATH],
  ['Which way should I go?', AtlasCommand.CLEARER_PATH],
  ['Repeat that', AtlasCommand.REPEAT],
  ['Say again', AtlasCommand.REPEAT],
];
for (const [input, intent] of scene) {
  test(`scene: "${input}" → ${intent}`, () => eq(parseCommand(input).intent, intent));
}

// ── Mode controls ─────────────────────────────────────────────────────────--
const modes: Array<[string, AtlasCommand]> = [
  ['Use demo mode', AtlasCommand.MODE_DEMO],
  ['Switch to demo mode', AtlasCommand.MODE_DEMO],
  ['Use live camera mode', AtlasCommand.MODE_LIVE],
  ['Show debug', AtlasCommand.SHOW_DEBUG],
  ['Show debug panel', AtlasCommand.SHOW_DEBUG],
  ['Hide debug', AtlasCommand.HIDE_DEBUG],
  ['Hide debug panel', AtlasCommand.HIDE_DEBUG],
];
for (const [input, intent] of modes) {
  test(`mode: "${input}" → ${intent}`, () => eq(parseCommand(input).intent, intent));
}

// ── Text reading ──────────────────────────────────────────────────────────--
const reading = [
  'Read this', 'Read that', 'What does this say?', 'Read the sign',
  'Read the label', 'Read the menu', 'Can you read this?', 'What does that sign say?',
];
for (const input of reading) {
  test(`read: "${input}" → READ_TEXT`, () => eq(parseCommand(input).intent, AtlasCommand.READ_TEXT));
}

// ── Object finding (intent + target) ─────────────────────────────────────────
const finding: Array<[string, string | undefined]> = [
  ['Find a door', 'door'],
  ['Where is the door?', 'door'],
  ['Find a chair', 'chair'],
  ['Where is the nearest chair?', 'chair'],
  ['Find the exit', 'exit'],
  ['Where is the exit?', 'exit'],
  ['Find the elevator', 'elevator'],
  ['Do you see an elevator?', 'elevator'],
  ['Can you find a door for me?', 'door'],
  ['Help me locate a chair', 'chair'],
  ['Where is an exit?', 'exit'],
  ['Atlas, find the door', 'door'],
  ['Find something', undefined],
];
for (const [input, target] of finding) {
  test(`find: "${input}" → FIND_OBJECT/${target}`, () => {
    const p = parseCommand(input);
    eq(p.intent, AtlasCommand.FIND_OBJECT, 'intent');
    eq(p.target, target as never, 'target');
  });
}

// ── Edge cases ────────────────────────────────────────────────────────────--
suite('commandParser/edge');
test('empty string → UNKNOWN', () => eq(parseCommand('').intent, AtlasCommand.UNKNOWN));
test('whitespace only → UNKNOWN', () => eq(parseCommand('    ').intent, AtlasCommand.UNKNOWN));
test('gibberish → UNKNOWN', () => eq(parseCommand('banana helicopter').intent, AtlasCommand.UNKNOWN));
test('punctuation heavy → still parses', () => eq(parseCommand('!!! Read this???').intent, AtlasCommand.READ_TEXT));
test('all caps → still parses', () => eq(parseCommand('FIND THE EXIT').intent, AtlasCommand.FIND_OBJECT));
test('filler + atlas prefix → still parses', () =>
  eq(parseCommand('Hey Atlas, can you please tell me what is ahead?').intent, AtlasCommand.WHAT_IS_AHEAD));
test('malformed non-string (cast) → UNKNOWN, no throw', () =>
  eq(parseCommand(null as unknown as string).intent, AtlasCommand.UNKNOWN));
test('malformed number (cast) → UNKNOWN, no throw', () =>
  eq(parseCommand(42 as unknown as string).intent, AtlasCommand.UNKNOWN));
test('stop is matched before start in "stop atlas"', () =>
  eq(parseCommand('stop atlas').intent, AtlasCommand.STOP));
