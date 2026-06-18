import { suite, test, eq, assert, notIncludes } from './harness';
import { PriorityEngine, buildOpenPathText } from '../src/services/guidance/priorityEngine';
import type { DetectionResult, Detection } from '../src/types';

suite('priorityEngine');

function res(partial: Partial<DetectionResult>): DetectionResult {
  return {
    detections: [],
    openPath: 'unknown',
    confidence: 'high',
    rawDescription: '',
    ...partial,
  };
}
const det = (label: string, severity: Detection['severity']): Detection => ({
  label, severity, direction: 'center', distance: 'close',
});

test('critical hazard takes priority over high', () => {
  const e = new PriorityEngine();
  const g = e.evaluate(res({ detections: [det('chair', 'high'), det('step', 'critical')] }), 'ok');
  assert(g !== null, 'expected guidance');
  eq(g!.severity, 'critical');
});

test('duplicate obstacle within cooldown is suppressed', () => {
  const e = new PriorityEngine();
  const first = e.evaluate(res({ detections: [det('chair', 'high')] }), 'ok');
  const second = e.evaluate(res({ detections: [det('chair', 'high')] }), 'ok');
  assert(first !== null, 'first should speak');
  eq(second, null, 'second identical within cooldown should be suppressed');
});

test('a different higher-severity label still fires after a high one', () => {
  const e = new PriorityEngine();
  e.evaluate(res({ detections: [det('chair', 'high')] }), 'ok');
  const g = e.evaluate(res({ detections: [det('step', 'critical')] }), 'ok');
  assert(g !== null && g.severity === 'critical', 'critical step should fire');
});

test('orientation problem overrides scene detections', () => {
  const e = new PriorityEngine();
  const g = e.evaluate(res({ detections: [det('chair', 'high')] }), 'too_low');
  assert(g !== null, 'expected orientation guidance');
  eq(g!.label, '__orientation__');
  eq(g!.severity, 'critical');
});

test('low-confidence detections are suppressed (not spoken as obstacles)', () => {
  const e = new PriorityEngine();
  const g = e.evaluate(res({ detections: [det('chair', 'high')], confidence: 'low' }), 'ok');
  assert(g !== null, 'expected fallback guidance');
  // Should NOT speak the chair; should ask to adjust instead.
  eq(g!.label, '__orientation__');
});

test('frame issue takes priority and uses its own text', () => {
  const e = new PriorityEngine();
  const g = e.evaluate(res({ frameIssue: 'Camera view is too dark.', confidence: 'low' }), 'ok');
  assert(g !== null, 'expected frame issue guidance');
  eq(g!.label, '__frameQuality__');
  eq(g!.text, 'Camera view is too dark.');
});

test('open path change announced once, then suppressed when unchanged', () => {
  const e = new PriorityEngine();
  const first = e.evaluate(res({ openPath: 'left' }), 'ok');
  const second = e.evaluate(res({ openPath: 'left' }), 'ok');
  assert(first !== null && first.label === '__openPath__', 'first open-path should speak');
  eq(second, null, 'unchanged open path should not repeat');
});

test('reset clears cooldown history', () => {
  const e = new PriorityEngine();
  e.evaluate(res({ detections: [det('chair', 'high')] }), 'ok');
  e.reset();
  const g = e.evaluate(res({ detections: [det('chair', 'high')] }), 'ok');
  assert(g !== null, 'after reset the same detection should speak again');
});

test('empty result with ok orientation yields no guidance', () => {
  const e = new PriorityEngine();
  eq(e.evaluate(res({}), 'ok'), null);
});

suite('priorityEngine/safety-language');
test('open-path text never makes an unhedged safety claim', () => {
  for (const p of ['left', 'center', 'right'] as const) {
    const text = buildOpenPathText(p);
    notIncludes(text, 'you are clear', 'no "you are clear"');
    notIncludes(text, 'path is clear', 'no unhedged "path is clear"');
    notIncludes(text, 'is safe', 'no "is safe"');
    notIncludes(text, 'safe to', 'no "safe to"');
  }
});
