import type { FindObjectTarget } from '../../types';
import {
  validateFindObjectResponse,
  unavailableFindResponse,
  type FindObjectResponse,
} from './findObjectTypes';
import { LIVE_REQUEST_TIMEOUT_MS } from '../../constants/obstacles';

export interface FindObjectServiceResult {
  response: FindObjectResponse;
  source: 'demo' | 'live';
  /** True when the backend was unreachable / not configured / timed out (live only). */
  transportError: boolean;
  latencyMs: number;
}

export interface FindObjectService {
  /** Single-shot search for a target. Never throws. */
  find(imageBase64: string, target: FindObjectTarget): Promise<FindObjectServiceResult>;
  reset(): void;
}

// ── Demo simulator ─────────────────────────────────────────────────────────────
//
// Deterministic, clearly-labeled fake results so the demo works with no backend
// and no API key. These are NOT produced by any real camera or vision provider —
// the debug panel labels every one as "Demo Object Finder result".

function scenario(
  target: FindObjectTarget,
  partial: Partial<FindObjectResponse['result']>,
  frame: Partial<FindObjectResponse['frameQuality']> = {},
): FindObjectResponse {
  return {
    task: 'find_object',
    target,
    frameQuality: { usable: true, issues: [], confidence: 0.9, ...frame },
    result: {
      found: false,
      target,
      direction: 'unknown',
      clockDirection: 'unknown',
      distanceCategory: 'unknown',
      approximateDistanceFeet: null,
      confidence: 0,
      visibleInCurrentFrame: false,
      ...partial,
    },
    spokenGuidance: '',
  };
}

const DEMO_SCENARIOS: Record<FindObjectTarget, FindObjectResponse[]> = {
  door: [
    scenario('door', { found: true, visibleInCurrentFrame: true, direction: 'left',  clockDirection: 'eleven_o_clock', distanceCategory: 'medium', confidence: 0.82 }),
    scenario('door', { found: true, visibleInCurrentFrame: true, direction: 'right', clockDirection: 'two_o_clock',    distanceCategory: 'medium', confidence: 0.78 }),
    scenario('door', { found: false, visibleInCurrentFrame: false }),
  ],
  chair: [
    scenario('chair', { found: true, visibleInCurrentFrame: true, direction: 'right', clockDirection: 'one_o_clock', distanceCategory: 'near', confidence: 0.8 }),
    // Mid confidence → cautious "may be"
    scenario('chair', { found: true, visibleInCurrentFrame: true, direction: 'left', clockDirection: 'unknown', distanceCategory: 'unknown', confidence: 0.55 }),
    // Low confidence positive → suppressed by the builder ("cannot reliably locate")
    scenario('chair', { found: true, visibleInCurrentFrame: true, direction: 'center', clockDirection: 'unknown', distanceCategory: 'unknown', confidence: 0.4 }),
  ],
  exit: [
    scenario('exit', { found: true, visibleInCurrentFrame: true, direction: 'left',   clockDirection: 'eleven_o_clock', distanceCategory: 'medium', confidence: 0.82 }),
    scenario('exit', { found: true, visibleInCurrentFrame: true, direction: 'center', clockDirection: 'twelve_o_clock', distanceCategory: 'far',    confidence: 0.7 }),
    scenario('exit', { found: false, visibleInCurrentFrame: false }),
  ],
  elevator: [
    scenario('elevator', { found: true, visibleInCurrentFrame: true, direction: 'right', clockDirection: 'one_o_clock', distanceCategory: 'medium', confidence: 0.8 }),
    scenario('elevator', { found: false, visibleInCurrentFrame: false }),
  ],
};

// Simulated latency so the "Looking for…" state is visible during the demo.
const DEMO_LATENCY_MS = 700;

export class MockFindObjectService implements FindObjectService {
  private index: Record<FindObjectTarget, number> = { door: 0, chair: 0, exit: 0, elevator: 0 };

  async find(_imageBase64: string, target: FindObjectTarget): Promise<FindObjectServiceResult> {
    const start = Date.now();
    await new Promise<void>((resolve) => setTimeout(resolve, DEMO_LATENCY_MS));
    const scenarios = DEMO_SCENARIOS[target];
    const response = scenarios[this.index[target] % scenarios.length];
    this.index[target] += 1;
    return {
      // Re-validate even mock data so the same safety guarantees apply everywhere.
      response: validateFindObjectResponse(response, target),
      source: 'demo',
      transportError: false,
      latencyMs: Date.now() - start,
    };
  }

  reset(): void {
    this.index = { door: 0, chair: 0, exit: 0, elevator: 0 };
  }
}

// ── Live backend service ────────────────────────────────────────────────────────
//
// Sends one fresh frame + target to the backend's /find-object endpoint. The
// Anthropic key lives ONLY on the server; this client only knows the backend URL.

export class LiveFindObjectService implements FindObjectService {
  private readonly backendUrl: string;

  constructor(backendUrl: string) {
    this.backendUrl = backendUrl;
  }

  async find(imageBase64: string, target: FindObjectTarget): Promise<FindObjectServiceResult> {
    const start = Date.now();

    if (!this.backendUrl) {
      return { response: unavailableFindResponse(target), source: 'live', transportError: true, latencyMs: 0 };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), LIVE_REQUEST_TIMEOUT_MS);

      const res = await fetch(`${this.backendUrl}/find-object`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64, task: 'find_object', target }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      const raw: unknown = await res.json();
      return {
        response: validateFindObjectResponse(raw, target),
        source: 'live',
        transportError: false,
        latencyMs: Date.now() - start,
      };
    } catch {
      return {
        response: unavailableFindResponse(target),
        source: 'live',
        transportError: true,
        latencyMs: Date.now() - start,
      };
    }
  }

  reset(): void {
    /* stateless */
  }
}
