import { AtlasCommand, type ParsedCommand } from './commandTypes';
import type { FindObjectTarget } from '../../types';

// Recognised Find Object targets and the words that map to them.
const TARGET_PATTERNS: Array<[FindObjectTarget, RegExp]> = [
  ['door',     /\bdoor(way|s)?\b/],
  ['elevator', /\belevator(s)?\b|\blift\b/],
  ['exit',     /\bexit(s)?\b|\bway out\b/],
  ['chair',    /\bchair(s)?\b|\bseat(s)?\b/],
];

export function detectFindTarget(s: string): FindObjectTarget | undefined {
  for (const [target, pattern] of TARGET_PATTERNS) {
    if (pattern.test(s)) return target;
  }
  return undefined;
}

// Words stripped before intent matching. Order matters — longer phrases first.
const FILLER_PATTERNS = [
  /\bcan you (please )?\b/g,
  /\bcould you (please )?\b/g,
  /\bwill you (please )?\b/g,
  /\bwould you (please )?\b/g,
  /\bi('d| would) like( you)? to\b/g,
  /\bplease\b/g,
  /\bhey atlas[,]?\b/g,
  /\batlas[,]?\b/g,
  /\bhey[,]?\b/g,
  /\btell me\b/g,
  /\bshow me\b/g,
  /\bi want to know\b/g,
];

function normalize(text: string): string {
  let s = text.toLowerCase();
  // Expand common contractions before stripping punctuation
  s = s.replace(/what's/g, 'what is');
  s = s.replace(/whats/g, 'what is');
  s = s.replace(/where's/g, 'where is');
  s = s.replace(/there's/g, 'there is');
  s = s.replace(/can't/g, 'cannot');
  // Strip punctuation
  s = s.replace(/[^a-z0-9\s]/g, ' ');
  // Remove filler
  for (const pat of FILLER_PATTERNS) {
    s = s.replace(pat, ' ');
  }
  return s.replace(/\s+/g, ' ').trim();
}

interface IntentRule {
  intent: AtlasCommand;
  // Returns 0 (no match) or a confidence score
  score: (s: string) => number;
}

// Rules evaluated in priority order — first rule with score > 0 wins.
// STOP is listed before START to prevent "stop atlas" matching START.
const RULES: IntentRule[] = [
  {
    intent: AtlasCommand.STOP,
    score: (s) =>
      /\b(stop|halt|end|shut|deactivate|turn off|disable)\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.PAUSE,
    score: (s) => /\bpause\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.RESUME,
    score: (s) => /\b(resume|continue|unpause|restart)\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.START,
    // Note: "go" is intentionally NOT a trigger — it is ambiguous and collides
    // with clearer-path queries like "which way should I go?".
    score: (s) =>
      /\b(start|begin|activate|turn on|launch|enable)\b/.test(s) ? 0.9 : 0,
  },
  {
    // Placed before DESCRIBE_AREA so "read the room number" / "read the sign"
    // are not captured by the "room" keyword in the describe rule.
    intent: AtlasCommand.READ_TEXT,
    score: (s) => {
      if (/\bread\b/.test(s)) return 0.95;                       // read this/that/the sign/label/menu
      if (/\bwhat does\b.*\b(say|read)\b/.test(s)) return 0.9;    // what does this/that sign say
      if (/\bwhat (is|s)\b.*\b(sign|label|menu)\b/.test(s)) return 0.85;
      return 0;
    },
  },
  {
    // Placed before DESCRIBE_AREA/WHAT_IS_AHEAD/CLEARER_PATH so object searches
    // win over the "where"/"see"/"find" keywords those rules also use.
    intent: AtlasCommand.FIND_OBJECT,
    score: (s) => {
      const hasFindVerb = /\b(find|locate|look for|search for|searching for)\b/.test(s);
      const hasWhereCue = /\b(where is|wheres|do you see|can you see|see any|is there|nearest)\b/.test(s);
      const target = detectFindTarget(s);
      // Explicit find verb works even without a recognised target (→ helpful prompt).
      if (hasFindVerb) return 0.9;
      // "where is the door" / "do you see an elevator" — only when a target is named.
      if (hasWhereCue && target) return 0.9;
      return 0;
    },
  },
  {
    intent: AtlasCommand.DESCRIBE_AREA,
    score: (s) =>
      /\b(describe|description|room|area|space|surroundings|around me|scene)\b/.test(s)
        ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.WHAT_IS_AHEAD,
    score: (s) => {
      if (/what is (ahead|in front|there|coming)/.test(s)) return 0.95;
      if (/\b(ahead|in front of me|whats coming|see ahead)\b/.test(s)) return 0.85;
      if (/\bwhat (do you |can you )?(see|detect|find)\b/.test(s)) return 0.8;
      return 0;
    },
  },
  {
    intent: AtlasCommand.CLEARER_PATH,
    score: (s) => {
      if (/\b(clearer|clear|open|safer|best)\b.*(path|way|direction|route)\b/.test(s)) return 0.9;
      if (/\b(where|which).*(go|walk|move|step|direction)\b/.test(s)) return 0.8;
      if (/\bclearer\b/.test(s)) return 0.85;
      return 0;
    },
  },
  {
    intent: AtlasCommand.REPEAT,
    score: (s) =>
      /\b(repeat|say again|again|once more|come again|say that again|what did you say)\b/.test(s)
        ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.MODE_DEMO,
    score: (s) =>
      /\bdemo\b/.test(s) && /\b(mode|use|switch|change)\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.MODE_LIVE,
    score: (s) =>
      /\blive\b/.test(s) && /\b(camera|mode|use|switch|change)\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.SHOW_DEBUG,
    score: (s) => /\bshow\b.*\b(debug|panel)\b/.test(s) ? 0.9 : 0,
  },
  {
    intent: AtlasCommand.HIDE_DEBUG,
    score: (s) => /\bhide\b.*\b(debug|panel)\b/.test(s) ? 0.9 : 0,
  },
];

export function parseCommand(rawText: string): ParsedCommand {
  // Defensive: tolerate malformed/non-string transcript data without throwing.
  const safeRaw = typeof rawText === 'string' ? rawText : '';
  const normalizedText = normalize(safeRaw);

  for (const rule of RULES) {
    const confidence = rule.score(normalizedText);
    if (confidence > 0) {
      const parsed: ParsedCommand = { intent: rule.intent, normalizedText, rawText, confidence };
      if (rule.intent === AtlasCommand.FIND_OBJECT) {
        parsed.target = detectFindTarget(normalizedText);
      }
      return parsed;
    }
  }

  return { intent: AtlasCommand.UNKNOWN, normalizedText, rawText: safeRaw, confidence: 0 };
}
