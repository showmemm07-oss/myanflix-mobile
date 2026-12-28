import { createContext, useState, type ReactNode, type Ref } from "react";
import {
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardFormScrollView } from "@/components/common/KeyboardFormScrollView";
import { LotteryTopBar, type LotteryTopBarProps } from "@/lottery/components/LotteryTopBar";
import { useLtClearance } from "@/lottery/hooks/useLtClearance";
import { LT, LT_LAYOUT, LT_SPACE } from "@/lottery/theme/tokens";

/**
 * The buy bar reports its COVER here: how far its top edge stands above the
 * page's bottom edge. The screen keeps that much, plus air, clear under its
 * content. A bar reports 0 as it unmounts; no bar, no report.
 */
export const BuyBarCoverContext = createContext<(cover: number) => void>(() => {});

/**
 * How far the page is scrolled into the room the open keyboard added under it
 * (KeyboardFormScrollView's `endShift`): the buy bar moves up by it, so it
 * comes up with the end of the page instead of riding on the keyboard.
 */
export const PageEndShiftContext = createContext<SharedValue<number> | null>(null);

export interface LotteryScreenProps {
  topBar: LotteryTopBarProps;
  children?: ReactNode;
  /** The page footer (LotteryFooter), last in the column. */
  footer?: ReactNode;
  /** Draw and DreamTickets: the content clears the buy bar too (212 above the inset, not 100). */
  withBuyBar?: boolean;
  /** Drawn over the page after the scroll view — the BuyBar. */
  overlay?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Extra style for the 560pt content column (e.g. a different top padding). */
  contentStyle?: StyleProp<ViewStyle>;
  /** "on-drag" on a page whose content is a search's results: scrolling them closes the keyboard. */
  keyboardDismissMode?: ScrollViewProps["keyboardDismissMode"];
}

/**
 * THE LOTTERY PAGE SHELL (lt-base `.lt-main`): warm paper, the Lottery top bar
 * IN FLOW above the scroll (it never scrolls away), then one column — 16pt
 * gutters, at most 560 wide and centred on tablets, 32pt between sections,
 * 16 on top — whose bottom clears the floating dock (or the dock + buy bar)
 * on this device.
 *
 * Typing is the app's own KeyboardFormScrollView: a field you can see stays
 * where it is, one under the keyboard moves up just enough, and the page
 * scrolls with the keyboard open. The dock steps aside by itself
 * (LotteryDock), and the buy bar stays behind the keyboard.
 *
 * With a buy bar the bottom padding is the larger of the board's 212 and the
 * bar's measured cover plus air (BuyBarCoverContext).
 */
export function LotteryScreen({
  topBar,
  children,
  footer,
  withBuyBar = false,
  overlay,
  scrollRef,
  onScroll,
  contentStyle,
  keyboardDismissMode,
}: LotteryScreenProps) {
  const insets = useSafeAreaInsets();
  const clearance = useLtClearance();
  const [barCover, setBarCover] = useState(0);
  const endShift = useSharedValue(0);
  const paddingBottom = withBuyBar ? Math.max(clearance.bar, barCover + LT_LAYOUT.contentAir) : clearance.dock;
  // Over the keyboard there is no phone bar to stay clear of, and no dock: the
  // end of the page (or the buy bar) comes to rest right above it.
  const extraKeyboardSpace = withBuyBar ? -insets.bottom : LT_LAYOUT.contentAir - clearance.dock;
  return (
    <BuyBarCoverContext.Provider value={setBarCover}>
      <PageEndShiftContext.Provider value={endShift}>
        <View style={styles.screen}>
          <LotteryTopBar {...topBar} />
          <KeyboardFormScrollView
            ref={scrollRef}
            onScroll={onScroll}
            extraKeyboardSpace={extraKeyboardSpace}
            endShift={withBuyBar ? endShift : undefined}
            keyboardDismissMode={keyboardDismissMode}
            showsVerticalScrollIndicator={false}
            style={styles.fill}
            contentContainerStyle={{ paddingBottom }}
          >
            <View style={[styles.column, contentStyle]}>
              {children}
              {footer}
            </View>
          </KeyboardFormScrollView>
          {overlay}
        </View>
      </PageEndShiftContext.Provider>
    </BuyBarCoverContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: LT.paper },
  fill: { flex: 1 },
  column: {
    width: "100%",
    maxWidth: LT_SPACE.contentMax,
    alignSelf: "center",
    paddingTop: LT_SPACE.s4,
    paddingHorizontal: LT_SPACE.gutter,
    gap: LT_SPACE.section,
  },
});
