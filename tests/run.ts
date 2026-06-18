/**
 * Atlas QA test entry point.
 *
 * Run with:  npm test   (uses the tsx binary bundled in server/node_modules)
 *
 * Imports each suite (which registers its cases on import), then runs them all.
 * Only framework-free modules are exercised — no React Native / Expo natives.
 */
import './commandParser.test';
import './priorityEngine.test';
import './visionSchema.test';
import './textReading.test';
import './findObject.test';
import { runAll } from './harness';

runAll();
