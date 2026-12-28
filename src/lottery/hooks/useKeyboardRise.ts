import {
  useKeyboardHandler,
  useReanimatedFocusedInput,
  useWindowDimensions,
} from "react-native-keyboard-controller";
import { useReducedMotion, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { LT_EASE } from "@/lottery/theme/tokens";

/** Kept clear between the typed line and the keyboard: the rest of its box and row, and some air. */
const FIELD_ROOM = 28;
/** Moving on to another box while the keyboard is already up. */
const STEP_MS = 200;

/**
 * How far a bottom sheet has to rise so that the box being typed in is seen
 * above the keyboard — and no further: 0 while the box is already in sight.
 * It moves frame by frame with the keyboard, and back down with it.
 *
 * For a sheet whose content fits (LtSheet with `keyboardAware`): there is
 * nothing to scroll, so the sheet itself is what moves "just enough", as
 * KeyboardFormScrollView does for a page. The rest of the sheet, its buttons
 * too, stays behind the keyboard until it closes.
 */
export function useKeyboardRise(enabled: boolean): SharedValue<number> {
  // The library's own window height: the one its keyboard heights are measured in.
  const { height: windowHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { input } = useReanimatedFocusedInput();
  const rise = useSharedValue(0);
  /** Where the sheet stands with the keyboard down (0) and up; the keyboard's own progress runs between them. */
  const whenDown = useSharedValue(0);
  const whenUp = useSharedValue(0);

  useKeyboardHandler({
    onStart: (event) => {
      "worklet";
      if (event.height === 0) {
        whenUp.value = rise.value;
        whenDown.value = 0;
        return;
      }
      const box = input.value?.layout;
      const hidden = enabled && box ? box.absoluteY + box.height + FIELD_ROOM - (windowHeight - event.height) : 0;
      whenDown.value = rise.value;
      whenUp.value = rise.value + Math.max(0, hidden);
    },
    onMove: (event) => {
      "worklet";
      rise.value = whenDown.value + (whenUp.value - whenDown.value) * event.progress;
    },
    onEnd: (event) => {
      "worklet";
      const end = event.height === 0 ? 0 : whenUp.value;
      // Already there after a keyboard that moved; another box under an open keyboard gets here without a move.
      if (Math.abs(rise.value - end) < 0.5) return;
      rise.value = reduceMotion ? end : withTiming(end, { duration: STEP_MS, easing: LT_EASE });
    },
  });

  return rise;
}
