import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ForwardedRef,
} from "react";
import {
  Platform,
  findNodeHandle,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
} from "react-native";
import Animated, {
  measure,
  runOnJS,
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useScrollOffset,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import {
  KeyboardAwareScrollView,
  useFocusedInputHandler,
  useKeyboardContext,
  useKeyboardHandler,
  useReanimatedFocusedInput,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";

/**
 * Kept clear between the line being typed and the keyboard: the rest of a
 * one-line field's box under that line (about 5pt) and some air.
 */
const FIELD_ROOM = 24;

/**
 * In a tall box, Android's measure of the line you are on is about one line
 * too low; iPhone's is exact.
 */
const MEASURED_LOW = Platform.OS === "android" ? 24 : 0;
/** A tall box from its top edge down to the foot of its first line, as measured, and a little air. */
const LINE_ROOM = 44 + MEASURED_LOW;
/**
 * The least a tall box is given where space is very tight (a short sheet and a
 * tall keyboard): the line itself is still clear of the keyboard, by 8pt.
 */
const LEAST_ROOM = 8 - MEASURED_LOW;

/** No one-line field's box is taller than this. */
const ONE_LINE_BOX = 80;
/** So much of a box may be cut off by the top edge and it still counts as seen. */
const CUT_OFF = 8;

/** The tallest keyboard a tall box was typed with since the app started; 0 until then. */
let tallestKeyboard = 0;
/** Until then this one is expected, or half of a small screen: rather too tall than too short. */
const TALL_KEYBOARD = 370;

function learnKeyboard(height: number) {
  tallestKeyboard = Math.max(tallestKeyboard, height);
}

/**
 * False while the surface a form sits on is still sliding in (BottomSheet,
 * LtSheet); true everywhere else. See `SettledScrollView`.
 */
export const FormSettledContext = createContext(true);

/** The form's own way back to its top, for `FormStep`. */
const FormTopContext = createContext<() => void>(() => {});

/**
 * Goes inside a page that shows several steps in turn (sign in, forgot
 * password): each new step starts at its own top, never mid-scroll. (The money
 * sheets give their whole form a `key` instead, which does the same.)
 */
export function FormStep({ step }: { step: string }) {
  const toTop = useContext(FormTopContext);
  useLayoutEffect(toTop, [step, toTop]);
  return null;
}

type AnimatedScrollViewProps = ComponentProps<typeof Animated.ScrollView>;

/**
 * The scroll view the library drives. It notes where the scroll view sits on
 * the screen when it is laid out, and a sheet is laid out below the screen
 * and only then slides up — so in a sheet that note is wrong, and a field you
 * can see would count as "scrolled off the top" and be moved. The note is
 * taken again once the sheet has arrived.
 */
const SettledScrollView = forwardRef(function SettledScrollView(
  { onLayout, ...rest }: AnimatedScrollViewProps,
  ref: ForwardedRef<Animated.ScrollView>,
) {
  const settled = useContext(FormSettledContext);
  const lastLayout = useRef<LayoutChangeEvent | null>(null);
  const report = useRef(onLayout);
  useEffect(() => {
    report.current = onLayout;
  }, [onLayout]);
  useEffect(() => {
    const event = lastLayout.current;
    if (settled && event && typeof report.current === "function") report.current(event);
  }, [settled]);

  return (
    <Animated.ScrollView
      ref={ref}
      {...rest}
      onLayout={(event: LayoutChangeEvent) => {
        lastLayout.current = event;
        if (typeof onLayout === "function") onLayout(event);
      }}
    />
  );
});

export interface KeyboardFormScrollViewProps extends ScrollViewProps {
  /**
   * What must stay clear between the line being typed and the keyboard (24 by
   * default, right for every one-line field). A tall box, or one whose buttons
   * belong to it (a comment and its Post), asks for more.
   */
  fieldRoom?: number;
  /** Added to the scroll room the open keyboard makes; negative where something under the form is behind the keyboard too. */
  extraKeyboardSpace?: number;
  /** False: a plain scroll view (LtSheet moves itself while everything in it fits). */
  enabled?: boolean;
  /**
   * Receives how far the form is scrolled into the room the open keyboard
   * added under it — 0 until you scroll past the form's own end. A bar pinned
   * under the form moves up by it, so it stays at the form's end: behind the
   * keyboard while you type, there when you scroll down to it.
   */
  endShift?: SharedValue<number>;
}

/**
 * THE scroll view of every page and sheet with a text field. One behaviour for
 * the whole app (the owner's choice, 28 Dec 2026: "i don't want to push to the
 * top"):
 *
 *  - a field you can still see does not move when you tap it;
 *  - a field the keyboard would cover moves up with the keyboard, by just
 *    enough to be seen;
 *  - the keyboard stays open while you scroll; a tap outside a field closes it;
 *  - nothing rides on the keyboard: the buttons stay at the end of the form,
 *    and the page can always be scrolled far enough to reach them.
 *
 * react-native-keyboard-controller does the measuring and moves the page frame
 * by frame with the keyboard, the same on iPhone and Android and inside a
 * Modal. So a screen must NOT also wrap this in a KeyboardAvoidingView or add
 * the keyboard's height to its own padding: it would be counted twice.
 */
export const KeyboardFormScrollView = forwardRef(function KeyboardFormScrollView(
  {
    fieldRoom = FIELD_ROOM,
    extraKeyboardSpace = 0,
    endShift,
    keyboardShouldPersistTaps = "handled",
    onLayout,
    onContentSizeChange,
    onScrollBeginDrag,
    children,
    ...rest
  }: KeyboardFormScrollViewProps,
  ref: ForwardedRef<ScrollViewInstance>,
) {
  const scroller = useAnimatedRef<ScrollViewInstance>();
  const setRef = useCallback(
    (view: KeyboardAwareScrollViewRef | null) => {
      const instance = view as ScrollViewInstance | null;
      scroller(instance);
      if (typeof ref === "function") ref(instance);
      else if (ref) ref.current = instance;
    },
    [ref, scroller],
  );
  const offset = useScrollOffset(scroller);
  const viewHeight = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  /** 0 with the keyboard down, minus its height with it up. */
  const { height: keyboard } = useKeyboardContext().reanimated;

  // Where little of the form is left in sight (under the player on a small
  // phone, a short sheet), the line you type comes before the rest of a tall
  // box: asking for all of `fieldRoom` would push that line out at the top.
  // Decided before the keyboard opens, by the ones seen so far: the library
  // scrolls once more whenever this number changes, and in the middle of the
  // keyboard's own movement that goes too far.
  const tallBox = fieldRoom > FIELD_ROOM;
  const [room, setRoom] = useState(fieldRoom);
  const { height: windowHeight } = useWindowDimensions();
  const fitRoom = (formHeight: number) => {
    if (!tallBox) return;
    const keyboardHeight = tallestKeyboard || Math.min(TALL_KEYBOARD, windowHeight / 2);
    const inSight = formHeight - (keyboardHeight + extraKeyboardSpace);
    setRoom(Math.min(fieldRoom, Math.max(LEAST_ROOM, inSight - LINE_ROOM)));
  };

  useAnimatedReaction(
    () => {
      const end = Math.max(0, contentHeight.value - viewHeight.value);
      // Never more than the keyboard itself: iOS also reports the bounce past the end.
      return Math.min(Math.max(0, offset.value - end), Math.abs(keyboard.value));
    },
    (pastTheEnd) => {
      if (endShift) endShift.value = pastTheEnd;
    },
  );

  // Typing into a box that is half under the top edge: the library brings one
  // back only when it is out of sight altogether. This one comes down by what
  // is missing. (A tall box is left alone: the line you type may well be in
  // sight while its top is not.)
  const viewTag = useSharedValue<number | null>(null);
  const { input } = useReanimatedFocusedInput();
  useFocusedInputHandler({
    onChangeText: () => {
      "worklet";
      const box = input.value;
      if (!box || box.parentScrollViewTarget !== viewTag.value || box.layout.height > ONE_LINE_BOX) return;
      const view = measure(scroller);
      const cutOff = view ? view.pageY - box.layout.absoluteY : 0;
      if (cutOff <= CUT_OFF || cutOff >= box.layout.height) return;
      scrollTo(scroller, 0, Math.max(0, offset.value - cutOff - FIELD_ROOM), true);
    },
  });

  // As the keyboard closes, the library takes its extra room away, going by the
  // form as it was when the closing began. When the form turned shorter or
  // longer in that moment (the next step, an answer from the server) that left
  // it scrolled past its own end, or short of it with your own reply out of
  // sight. So where it comes to rest is checked once the keyboard is down.
  const closing = useSharedValue(false);
  const topNext = useSharedValue(false);
  /** Where you were when the closing began, if that was in the extra room; else null. */
  const cameFrom = useSharedValue<number | null>(null);
  useKeyboardHandler({
    onStart: (event) => {
      "worklet";
      closing.value = event.height === 0;
      const pastTheEnd = offset.value > contentHeight.value - viewHeight.value;
      cameFrom.value = closing.value && pastTheEnd ? offset.value : null;
      if (closing.value) return;
      // A field of the new step was tapped: the page is where typing needs it.
      topNext.value = false;
      if (tallBox && input.value?.parentScrollViewTarget === viewTag.value) runOnJS(learnKeyboard)(event.height);
    },
  });
  useAnimatedReaction(
    () => ({ down: keyboard.value === 0, end: Math.max(0, contentHeight.value - viewHeight.value) }),
    ({ down, end }, before) => {
      if (!down || before === null) return;
      const rest = topNext.value ? 0 : end;
      const back = topNext.value || cameFrom.value === null ? 0 : Math.min(cameFrom.value, end);
      closing.value = false;
      topNext.value = false;
      cameFrom.value = null;
      if (offset.value > rest + 1) scrollTo(scroller, 0, rest, true);
      else if (offset.value < back - 1) scrollTo(scroller, 0, back, true);
    },
  );
  const toTop = useCallback(() => {
    // Not on the screen yet: it opens at its top anyway.
    if (!scroller.current) return;
    runOnUI(() => {
      "worklet";
      // A closing keyboard is still moving the page: right after it, then.
      if (closing.value) topNext.value = true;
      else scrollTo(scroller, 0, 0, false);
    })();
  }, [closing, scroller, topNext]);

  return (
    <KeyboardAwareScrollView
      ref={setRef}
      {...rest}
      ScrollViewComponent={SettledScrollView}
      bottomOffset={room}
      extraKeyboardSpace={extraKeyboardSpace}
      // Android's own scrolling to a focused field stays off: it moves the page
      // at once, before the keyboard, and to a wrong spot for a field that has
      // only just appeared (the comment box).
      scrollsChildToFocus={false}
      // What you scrolled to is where you stay: closing the keyboard must not
      // throw the form back to where it was before you typed.
      disableScrollOnKeyboardHide
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      onLayout={(event: LayoutChangeEvent) => {
        viewTag.value = findNodeHandle(scroller.current) ?? null;
        viewHeight.value = event.nativeEvent.layout.height;
        fitRoom(event.nativeEvent.layout.height);
        onLayout?.(event);
      }}
      onContentSizeChange={(width: number, height: number) => {
        contentHeight.value = height;
        onContentSizeChange?.(width, height);
      }}
      onScrollBeginDrag={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
        // Your own finger decides from here on.
        cameFrom.value = null;
        onScrollBeginDrag?.(event);
      }}
    >
      <FormTopContext.Provider value={toTop}>{children}</FormTopContext.Provider>
    </KeyboardAwareScrollView>
  );
});
