import {
  validateTextReadResponse,
  UNAVAILABLE_TEXT_RESPONSE,
  type TextReadResponse,
} from './textReadingTypes';
import { LIVE_REQUEST_TIMEOUT_MS } from '../../constants/obstacles';

export interface TextReadServiceResult {
  /** Validated, safe-to-consume structured response. */
  response: TextReadResponse;
  source: 'demo' | 'live';
  /** True when the backend was unreachable / not configured / timed out (live only). */
  transportError: boolean;
  latencyMs: number;
}

export interface TextReadingService {
  /** Single-shot text read. Never throws. */
  read(imageBase64: string): Promise<TextReadServiceResult>;
  reset(): void;
}

// ── Demo simulator ─────────────────────────────────────────────────────────────
//
// Deterministic, clearly-labeled fake results so the demo works with no backend
// and no API key. These are NOT produced by any real camera or OCR provider —
// the debug panel labels every one as "Demo OCR result".

const MOCK_TEXT_SCENARIOS: TextReadResponse[] = [
  {
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.94 },
    textResult: { readable: true, visibleText: 'Exit', contentType: 'sign', completeness: 'complete', confidence: 0.96 },
    spokenGuidance: '',
  },
  {
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.92 },
    textResult: { readable: true, visibleText: 'Room 204', contentType: 'room_number', completeness: 'complete', confidence: 0.93 },
    spokenGuidance: '',
  },
  {
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.9 },
    textResult: { readable: true, visibleText: 'Restroom', contentType: 'sign', completeness: 'complete', confidence: 0.91 },
    spokenGuidance: '',
  },
  {
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.95 },
    textResult: { readable: true, visibleText: 'Caution: Wet Floor', contentType: 'sign', completeness: 'complete', confidence: 0.94 },
    spokenGuidance: '',
  },
  {
    task: 'read_text',
    frameQuality: { usable: true, issues: [], confidence: 0.9 },
    textResult: { readable: true, visibleText: 'Elevator', contentType: 'sign', completeness: 'complete', confidence: 0.92 },
    spokenGuidance: '',
  },
  {
    // Demonstrates the honest "too unclear" safety path in Demo Mode.
    task: 'read_text',
    frameQuality: { usable: true, issues: ['too_blurry'], confidence: 0.45 },
    textResult: { readable: false, visibleText: null, contentType: 'unknown', completeness: 'uncertain', confidence: 0.3 },
    spokenGuidance: '',
  },
];

// Simulated latency so the "Reading text…" state is visible during the demo.
const DEMO_LATENCY_MS = 700;

export class MockTextReadingService implements TextReadingService {
  private index = 0;

  async read(_imageBase64: string): Promise<TextReadServiceResult> {
    const start = Date.now();
    await new Promise<void>((resolve) => setTimeout(resolve, DEMO_LATENCY_MS));
    const response = MOCK_TEXT_SCENARIOS[this.index % MOCK_TEXT_SCENARIOS.length];
    this.index += 1;
    return {
      // Re-validate even mock data so the same safety guarantees apply everywhere.
      response: validateTextReadResponse(response),
      source: 'demo',
      transportError: false,
      latencyMs: Date.now() - start,
    };
  }

  reset(): void {
    this.index = 0;
  }
}

// ── Live backend service ────────────────────────────────────────────────────────
//
// Sends one fresh frame to the backend's /read-text endpoint. The Anthropic API
// key lives ONLY on the server; this client only knows the backend URL.

export class LiveTextReadingService implements TextReadingService {
  private readonly backendUrl: string;

  constructor(backendUrl: string) {
    this.backendUrl = backendUrl;
  }

  async read(imageBase64: string): Promise<TextReadServiceResult> {
    const start = Date.now();

    if (!this.backendUrl) {
      return { response: { ...UNAVAILABLE_TEXT_RESPONSE }, source: 'live', transportError: true, latencyMs: 0 };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), LIVE_REQUEST_TIMEOUT_MS);

      const res = await fetch(`${this.backendUrl}/read-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64, task: 'read_text' }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      const raw: unknown = await res.json();
      return {
        response: validateTextReadResponse(raw),
        source: 'live',
        transportError: false,
        latencyMs: Date.now() - start,
      };
    } catch {
      // Network failure, timeout, or malformed transport — fail safe.
      return {
        response: { ...UNAVAILABLE_TEXT_RESPONSE },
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
