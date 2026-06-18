import { suite, test, eq, assert, includes, doesNotThrow } from './harness';
import {
  validateTextReadResponse,
  buildSpokenReading,
  MAX_SPOKEN_TEXT_CHARS,
  MIN_TEXT_CONFIDENCE,
  type TextReadResponse,
  type TextContentType,
} from '../src/services/textReading/textReadingTypes';

suite('textReading/validation');

test('malformed inputs never throw → safe unreadable outcome', () => {
  for (const bad of [null, undefined, 7, 'x', [], {}, { textResult: 'no' }]) {
    doesNotThrow(() => {
      const o = buildSpokenReading(validateTextReadResponse(bad as unknown));
      eq(o.readable, false);
      assert(o.spokenText.length > 0, 'has spoken fallback');
    }, `bad ${JSON.stringify(bad)}`);
  }
});

test('visibleText is capped on validation', () => {
  const v = validateTextReadResponse({
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.9 },
    textResult: { readable: true, visibleText: 'A'.repeat(5000), contentType: 'document', completeness: 'complete', confidence: 0.9 },
    spokenGuidance: '',
  });
  assert((v.textResult.visibleText ?? '').length <= 600, 'stored text capped');
});

suite('textReading/spoken');

function read(contentType: TextContentType, text: string | null, confidence: number, readable = true, completeness: 'complete' | 'partial' | 'uncertain' = 'complete', usable = true, issues: string[] = []): TextReadResponse {
  return validateTextReadResponse({
    task: 'read_text',
    frameQuality: { usable, issues, confidence: 0.9 },
    textResult: { readable, visibleText: text, contentType, completeness, confidence },
    spokenGuidance: 'IGNORED PROVIDER TEXT',
  });
}

test('confident short sign reads cautiously', () => {
  const o = buildSpokenReading(read('sign', 'Exit', 0.95));
  assert(o.readable && !o.suppressed, 'readable');
  includes(o.spokenText, 'Exit');
  includes(o.spokenText.toLowerCase(), 'appears');
});

test('room number', () => {
  const o = buildSpokenReading(read('room_number', 'Room 204', 0.93));
  includes(o.spokenText, 'Room 204');
});

test('label', () => {
  const o = buildSpokenReading(read('label', 'Caution', 0.9));
  includes(o.spokenText.toLowerCase(), 'label');
});

test('menu', () => {
  const o = buildSpokenReading(read('menu', 'Coffee 3 dollars', 0.9));
  includes(o.spokenText.toLowerCase(), 'menu');
});

test('long document is truncated to the cap and flagged partial', () => {
  const o = buildSpokenReading(read('document', 'word '.repeat(400), 0.9));
  assert(o.spokenText.length <= MAX_SPOKEN_TEXT_CHARS + 80, 'capped');
  includes(o.spokenText.toLowerCase(), 'part of the text');
});

test('partial completeness flagged', () => {
  const o = buildSpokenReading(read('sign', 'Gate', 0.9, true, 'partial'));
  includes(o.spokenText.toLowerCase(), 'part of the text');
});

test('too blurry frame → correction, no read', () => {
  const o = buildSpokenReading(read('unknown', null, 0, false, 'uncertain', false, ['too_blurry']));
  eq(o.readable, false);
  includes(o.spokenText.toLowerCase(), 'blurry');
});

test('too dark frame → correction', () => {
  const o = buildSpokenReading(read('unknown', null, 0, false, 'uncertain', false, ['too_dark']));
  includes(o.spokenText.toLowerCase(), 'dark');
});

test('text cut off frame → correction', () => {
  const o = buildSpokenReading(read('unknown', null, 0, false, 'uncertain', false, ['text_cut_off']));
  includes(o.spokenText.toLowerCase(), 'part of the text');
});

test('null text → not readable', () => {
  const o = buildSpokenReading(read('sign', null, 0.9, true));
  eq(o.readable, false);
});

test('low confidence positive is suppressed, never read as fact', () => {
  const o = buildSpokenReading(read('sign', 'Maybe Exit', MIN_TEXT_CONFIDENCE - 0.1));
  eq(o.suppressed, true);
  eq(o.readable, false);
  includes(o.spokenText.toLowerCase(), 'unclear');
});

test('provider spokenGuidance is never echoed verbatim', () => {
  const o = buildSpokenReading(read('sign', 'Exit', 0.95));
  assert(!o.spokenText.includes('IGNORED PROVIDER TEXT'), 'provider text not spoken');
});
