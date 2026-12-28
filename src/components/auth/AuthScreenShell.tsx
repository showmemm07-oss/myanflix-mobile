import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardFormScrollView } from "@/components/common/KeyboardFormScrollView";
import { theme } from "@/theme";

interface Props {
  /** The page, top to bottom — it draws its own top (AuthHero or AuthTopBar), which owns the status-bar inset. */
  children: ReactNode;
  /**
   * Pinned to the bottom while the page is short (SessionOffline's Retry /
   * Log out), and simply following the content once it is taller — a long
   * Burmese body at font scale 2.0 scrolls instead of sliding under it.
   */
  footer?: ReactNode;
}

/**
 * The page every auth screen sits on (Marquee): the near-black ground and the
 * app's form scroller. No card, no ticket — the boards put the fields straight
 * on the page under the artwork or the top bar.
 *
 * Typing is KeyboardFormScrollView's job: a field you can see stays where it
 * is, one under the keyboard moves up just enough, and the page scrolls down
 * to the button with the keyboard open.
 *
 * Purely presentational — it owns no auth state and calls no service.
 */
export function AuthScreenShell({ children, footer }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <KeyboardFormScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + theme.spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        {children}
        {footer ? (
          <>
            <View style={styles.footerSpacer} />
            <View style={styles.footer}>{footer}</View>
          </>
        ) : null}
      </KeyboardFormScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  flex: { flex: 1 },
  /**
   * Top-aligned like the boards: the art or the top bar starts at the very top
   * edge. It grows to the screen so a footer can sit at its foot while the
   * page is short.
   */
  content: { flexGrow: 1 },
  /** At least the boards' 32pt between the last line of copy and the pinned actions. */
  footerSpacer: { flexGrow: 1, minHeight: theme.spacing.xl },
  footer: { paddingHorizontal: theme.layout.screenPadding },
});
