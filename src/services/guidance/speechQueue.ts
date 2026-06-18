import * as Speech from 'expo-speech';
import type { Severity } from '../../types';
import { MAX_QUEUE_DEPTH } from '../../constants/obstacles';

interface SpeechItem {
  text: string;
  severity: Severity;
}

type OnStatusChange = (speaking: boolean, queueLength: number, currentText: string) => void;

/**
 * Wraps expo-speech with a bounded queue.
 *
 * Critical items immediately stop current speech and jump to the front.
 * All others are appended if there is room; oldest items are dropped when
 * the queue is full so stale guidance never plays after a long delay.
 */
export class SpeechQueue {
  private queue: SpeechItem[] = [];
  private currentlySpeaking = false;
  private onStatusChange: OnStatusChange;
  // Monotonic token identifying the *current* utterance. Incremented whenever we
  // stop or interrupt, so a late onDone/onError from an already-cancelled utterance
  // is ignored and cannot flip currentlySpeaking mid-speech or double-advance the queue.
  private generation = 0;

  constructor(onStatusChange: OnStatusChange) {
    this.onStatusChange = onStatusChange;
  }

  enqueue(text: string, severity: Severity): void {
    if (severity === 'critical') {
      // Interrupt immediately — stale guidance is dangerous for critical hazards.
      this.generation += 1;        // invalidate any in-flight utterance callback
      Speech.stop();
      this.queue = [{ text, severity }];
      this.currentlySpeaking = false;
    } else {
      if (this.queue.length < MAX_QUEUE_DEPTH) {
        this.queue.push({ text, severity });
      } else {
        // Replace the last non-critical item to avoid unbounded staleness.
        this.queue[this.queue.length - 1] = { text, severity };
      }
    }
    this.processQueue();
  }

  stop(): void {
    this.generation += 1;          // invalidate any in-flight utterance callback
    Speech.stop();
    this.queue = [];
    this.currentlySpeaking = false;
    this.onStatusChange(false, 0, '');
  }

  private processQueue(): void {
    if (this.currentlySpeaking || this.queue.length === 0) return;

    const item = this.queue.shift()!;
    this.currentlySpeaking = true;
    const myGeneration = this.generation;
    this.onStatusChange(true, this.queue.length, item.text);

    const finish = () => {
      // Ignore callbacks from utterances that were stopped/superseded.
      if (myGeneration !== this.generation) return;
      this.currentlySpeaking = false;
      this.onStatusChange(false, this.queue.length, '');
      this.processQueue();
    };

    Speech.speak(item.text, {
      rate: 0.95,
      pitch: 1.0,
      onDone: finish,
      onError: finish,
    });
  }
}
