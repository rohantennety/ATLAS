import { AtlasCommand, type ParsedCommand, type AtlasCommandContext } from './commandTypes';
import { buildOpenPathText } from '../guidance/priorityEngine';

export async function executeAtlasCommand(
  command: ParsedCommand,
  ctx: AtlasCommandContext,
): Promise<void> {
  const { intent } = command;

  switch (intent) {
    case AtlasCommand.START:
    case AtlasCommand.RESUME:
      if (!ctx.isActive) {
        ctx.start();
      } else {
        ctx.speak('Atlas is already scanning.', 'medium');
      }
      break;

    case AtlasCommand.STOP:
    case AtlasCommand.PAUSE:
      if (ctx.isActive) {
        ctx.stop();
      } else {
        ctx.speak('Atlas is not currently scanning.', 'medium');
      }
      break;

    case AtlasCommand.WHAT_IS_AHEAD: {
      if (!ctx.isActive) {
        ctx.speak('Atlas is not scanning. Say start Atlas first.', 'high');
        break;
      }
      if (
        ctx.atlasMode === 'live' &&
        ctx.orientationStatus !== 'ok' &&
        ctx.orientationStatus !== 'unknown'
      ) {
        ctx.speak(
          'I cannot assess the path reliably. Hold the phone more forward.',
          'high',
        );
        break;
      }
      const result = await ctx.analyzeNow('quick');
      if (!result) {
        if (ctx.atlasMode === 'live') {
          ctx.speak(
            'Live camera analysis is unavailable. Switch to demo mode or check the connection.',
            'high',
          );
        } else {
          ctx.speak('I cannot assess the path clearly in the current view.', 'high');
        }
      }
      break;
    }

    case AtlasCommand.DESCRIBE_AREA: {
      if (!ctx.isActive) {
        ctx.speak('Atlas is not scanning. Say start Atlas first.', 'high');
        break;
      }
      const result = await ctx.analyzeNow('describe');
      if (!result) {
        ctx.speak('I cannot describe the area clearly in the current view.', 'high');
      }
      break;
    }

    case AtlasCommand.CLEARER_PATH: {
      const det = ctx.lastDetection;
      if (det && det.openPath !== 'unknown' && det.openPath !== 'none') {
        ctx.speak(buildOpenPathText(det.openPath), 'medium');
      } else {
        ctx.speak(
          'I cannot determine the clearer direction from the current view.',
          'medium',
        );
      }
      break;
    }

    case AtlasCommand.READ_TEXT:
      // Single-shot read. The hook handles orientation gating, fresh capture,
      // backend fallback, length caps, and all cautious spoken phrasing.
      // Works whether or not the navigation scan loop is active.
      await ctx.readText();
      break;

    case AtlasCommand.FIND_OBJECT:
      // Single-shot search. The hook handles confirmation, orientation gating,
      // fresh capture, backend fallback, low-confidence suppression, and phrasing.
      if (!command.target) {
        ctx.speak('Try saying find a door, chair, exit, or elevator.', 'medium');
        break;
      }
      await ctx.findObject(command.target);
      break;

    case AtlasCommand.REPEAT:
      if (ctx.lastSpokenText) {
        ctx.speak(ctx.lastSpokenText, 'high');
      } else {
        ctx.speak('There is nothing to repeat yet.', 'medium');
      }
      break;

    case AtlasCommand.MODE_DEMO:
      ctx.setAtlasMode('demo');
      ctx.speak('Switching to demo mode.', 'medium');
      break;

    case AtlasCommand.MODE_LIVE:
      ctx.setAtlasMode('live');
      ctx.speak('Switching to live camera mode.', 'medium');
      break;

    case AtlasCommand.SHOW_DEBUG:
      ctx.setDebugVisible(() => true);
      break;

    case AtlasCommand.HIDE_DEBUG:
      ctx.setDebugVisible(() => false);
      break;

    case AtlasCommand.UNKNOWN:
    default:
      ctx.speak(
        "I did not understand that. Try saying, what is ahead?",
        'medium',
      );
      break;
  }
}
