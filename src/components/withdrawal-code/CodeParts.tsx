import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { ThemedText } from "@/components/ui/ThemedText";
import { FlowActionBar, FlowButton } from "@/components/wallet/MoneyFlow";
import { PressScale } from "@/components/wallet/PressScale";
import { SheetSuccess } from "@/components/wallet/SheetForm";
import { CodeGlyph, type CodeGlyphName } from "@/components/withdrawal-code/CodeGlyph";
import { ROW_INSET, SHEET_BODY_MAX_WIDTH } from "@/hooks/useWalletLayout";
import { useLanguage } from "@/localization/LanguageProvider";
import { theme, withAlpha } from "@/theme";

/**
 * The small pieces every withdrawal-code screen shares, drawn to the boards
 * (CreateCode, ConfirmCode, EnterCode, ChangeCode .dc.html).
 */

export type CodeStatus =
  | { tone: "error"; text: string }
  | { tone: "hint"; text: string }
  | { tone: "ok"; text: string }
  | null;

/**
 * The line under the dots: a refusal in red with its alert mark, a quiet
 * hint, or a green "Looks good" with a tick. It always keeps its 20pt so the
 * page does not jump when a message comes or goes. Announcing is the
 * caller's job (it knows when a message is new).
 */
export function CodeStatusLine({ status, style }: { status: CodeStatus; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.statusBox, style]}>
      {status ? (
        <View style={styles.statusRow}>
          {status.tone === "error" ? <CodeGlyph name="alert" size={18} color={theme.colors.danger} /> : null}
          {status.tone === "ok" ? <CodeGlyph name="check" size={18} color={theme.colors.success} /> : null}
          <ThemedText
            variant="muted"
            weight={status.tone === "hint" ? "regular" : "semibold"}
            tabular
            style={[
              styles.statusText,
              status.tone === "error" && styles.statusError,
              status.tone === "ok" && styles.statusOk,
            ]}
          >
            {status.text}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

interface LinkProps {
  title: string;
  onPress: () => void;
  glyph?: CodeGlyphName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * The boards' quiet actions under the dots — "Forgot code?", "Start over" —
 * crimson-link words in 15/22 ExtraBold, 44pt tall with 12pt either side.
 */
export function CodeLink({ title, onPress, glyph, disabled, style }: LinkProps) {
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.link, disabled && styles.linkDisabled, style]}
    >
      {glyph ? <CodeGlyph name={glyph} size={18} color={theme.colors.link} /> : null}
      <ThemedText weight="extrabold" style={styles.linkText}>
        {title}
      </ThemedText>
    </PressScale>
  );
}

/** The crimson-tinted disc over a code page's title (56pt), or the sheet's (48pt); red with a timer while locked. */
export function CodeDisc({ glyph, size, danger }: { glyph: CodeGlyphName; size: 56 | 48; danger?: boolean }) {
  const tone = danger ? theme.colors.danger : theme.colors.link;
  const fill = danger ? withAlpha(theme.colors.danger, 0.14) : withAlpha(theme.colors.primary, 0.14);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill }]}
    >
      <CodeGlyph name={glyph} size={size === 56 ? 28 : 24} color={tone} />
    </View>
  );
}

/**
 * What a finished page shows under its header (ChangeCode "saved"): the green
 * tick 48pt down, what happened, and Done pinned at the bottom.
 */
export function CodeDonePane({ title, body, onDone }: { title: string; body: string; onDone: () => void }) {
  const { t } = useLanguage();
  return (
    <>
      <ScrollView contentContainerStyle={styles.donePane} showsVerticalScrollIndicator={false}>
        <View style={[styles.narrow, styles.inset]}>
          <SheetSuccess title={title} body={body} haloSize={96} />
        </View>
      </ScrollView>
      <FlowActionBar contentStyle={styles.narrow}>
        <FlowButton title={t.withdrawalCode.done} variant="play" onPress={onDone} />
      </FlowActionBar>
    </>
  );
}

const styles = StyleSheet.create({
  narrow: { width: "100%", maxWidth: SHEET_BODY_MAX_WIDTH, alignSelf: "center" },
  inset: { paddingHorizontal: ROW_INSET },
  donePane: { paddingTop: theme.spacing.xxl, paddingBottom: theme.spacing.lg },
  statusBox: { minHeight: 20, alignSelf: "stretch", alignItems: "center" },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, maxWidth: "100%" },
  statusText: { flexShrink: 1, textAlign: "center", color: theme.colors.textFaint },
  statusError: { color: theme.colors.danger },
  statusOk: { color: theme.colors.success },
  link: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.sm,
    minHeight: theme.layout.minTouch,
    maxWidth: "100%",
    paddingHorizontal: 12,
  },
  linkDisabled: { opacity: 0.45 },
  linkText: { flexShrink: 1, fontSize: 15, lineHeight: 22, textAlign: "center", color: theme.colors.link },
  disc: { alignItems: "center", justifyContent: "center" },
});
