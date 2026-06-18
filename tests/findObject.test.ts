import { suite, test, eq, assert, includes, notIncludes, doesNotThrow } from './harness';
import {
  validateFindObjectResponse,
  buildSpokenFinding,
  unavailableFindResponse,
  MIN_FIND_CONFIDENCE,
  type FindObjectResponse,
} from '../src/services/findObject/findObjectTypes';
import type { FindObjectTarget } from '../src/types';

const TARGETS: FindObjectTarget[] = ['door', 'chair', 'exit', 'elevator'];

function find(
  target: FindObjectTarget,
  overrides: Partial<FindObjectResponse['result']>,
  frame: Partial<FindObjectResponse['frameQuality']> = {},
): FindObjectResponse {
  return validateFindObjectResponse({
    task: 'find_object',
    target,
    frameQuality: { usable: true, issues: [], confidence: 0.9, ...frame },
    result: {
      found: false, target, direction: 'unknown', clockDirection: 'unknown',
      distanceCategory: 'unknown', approximateDistanceFeet: null, confidence: 0,
      visibleInCurrentFrame: false, ...overrides,
    },
    spokenGuidance: 'IGNORED PROVIDER TEXT',
  }, target);
}

suite('findObject/validation');

test('malformed inputs never throw → safe not-found outcome', () => {
  for (const bad of [null, undefined, 9, 'x', [], {}, { result: 'no' }]) {
    doesNotThrow(() => {
      const o = buildSpokenFinding(validateFindObjectResponse(bad as unknown, 'door'));
      eq(o.found, false);
      assert(o.spokenText.length > 0, 'has spoken fallback');
    }, `bad ${JSON.stringify(bad)}`);
  }
});

test('wrong returned target is overridden by the requested target', () => {
  const v = validateFindObjectResponse({
    task: 'find_object', target: 'door',
    frameQuality: { usable: true, issues: [], confidence: 0.9 },
    result: { found: true, target: 'elevator', direction: 'right', clockDirection: 'two_o_clock', distanceCategory: 'medium', approximateDistanceFeet: null, confidence: 0.8, visibleInCurrentFrame: true },
    spokenGuidance: '',
  }, 'door');
  eq(v.target, 'door', 'top-level target trusted');
});

test('invalid direction/clock/distance enums → unknown', () => {
  const v = find('door', { found: true, visibleInCurrentFrame: true, confidence: 0.9, direction: 'sideways' as never, clockDirection: 'three_o_clock' as never, distanceCategory: 'teleport' as never });
  eq(v.result.direction, 'unknown');
  eq(v.result.clockDirection, 'unknown');
  eq(v.result.distanceCategory, 'unknown');
});

suite('findObject/spoken — per target');

for (const target of TARGETS) {
  test(`${target}: confident positive speaks cautiously`, () => {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: true, direction: 'right', clockDirection: 'two_o_clock', distanceCategory: 'medium', confidence: 0.85 }));
    assert(o.found && !o.suppressed, 'found');
    includes(o.spokenText.toLowerCase(), 'appears');
  });

  test(`${target}: medium confidence uses "may be"`, () => {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: true, direction: 'left', clockDirection: 'eleven_o_clock', confidence: 0.55 }));
    assert(o.found, 'still found');
    includes(o.spokenText.toLowerCase(), 'may be');
  });

  test(`${target}: low-confidence positive is suppressed`, () => {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: true, confidence: MIN_FIND_CONFIDENCE - 0.1 }));
    eq(o.found, false);
    eq(o.suppressed, true);
    includes(o.spokenText.toLowerCase(), 'cannot reliably locate');
  });

  test(`${target}: found:false → current-view-only wording`, () => {
    const o = buildSpokenFinding(find(target, { found: false, visibleInCurrentFrame: false }));
    eq(o.found, false);
    includes(o.spokenText.toLowerCase(), 'current view');
    notIncludes(o.spokenText, 'entire');
    notIncludes(o.spokenText, 'whole room');
    notIncludes(o.spokenText, 'searched the room');
  });

  test(`${target}: not visible in frame even if found=true → current-view wording`, () => {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: false, confidence: 0.9 }));
    eq(o.found, false);
    includes(o.spokenText.toLowerCase(), 'current view');
  });

  test(`${target}: frame-quality failure → correction, frameProblem`, () => {
    const o = buildSpokenFinding(find(target, { found: false }, { usable: false, issues: ['too_blurry'] }));
    eq(o.frameProblem, true);
    eq(o.found, false);
  });

  test(`${target}: unknown direction/distance still yields a sentence`, () => {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: true, confidence: 0.9, direction: 'unknown', clockDirection: 'unknown', distanceCategory: 'unknown' }));
    assert(o.found && o.spokenText.length > 0, 'non-empty sentence');
  });
}

suite('findObject/safety');

test('distance not mentioned when confidence below distance threshold', () => {
  const o = buildSpokenFinding(find('door', { found: true, visibleInCurrentFrame: true, direction: 'center', clockDirection: 'twelve_o_clock', distanceCategory: 'medium', confidence: 0.55 }));
  notIncludes(o.spokenText.toLowerCase(), 'distance away');
});

test('provider spokenGuidance is never echoed verbatim', () => {
  const o = buildSpokenFinding(find('door', { found: true, visibleInCurrentFrame: true, confidence: 0.9, direction: 'right', clockDirection: 'two_o_clock' }));
  assert(!o.spokenText.includes('IGNORED PROVIDER TEXT'), 'provider text not spoken');
});

test('transport-unavailable fallback is safe and never claims a find', () => {
  const o = buildSpokenFinding(unavailableFindResponse('elevator'));
  eq(o.found, false);
  assert(o.spokenText.length > 0, 'has fallback');
});

test('no finding ever claims the route is safe', () => {
  for (const target of TARGETS) {
    const o = buildSpokenFinding(find(target, { found: true, visibleInCurrentFrame: true, confidence: 0.9, direction: 'right', clockDirection: 'two_o_clock', distanceCategory: 'near' }));
    notIncludes(o.spokenText, 'is safe');
    notIncludes(o.spokenText, 'you are clear');
  }
});
