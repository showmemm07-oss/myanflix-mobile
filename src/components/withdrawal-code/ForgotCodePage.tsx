import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ThemedText } from "@/components/ui/ThemedText";
import { Rise } from "@/components/auth/AuthParts";
import { FlowActionBar, FlowButton, FlowHeader, FlowLabel, flowActionBar } from "@/components/wallet/MoneyFlow";
import { ErrorNotice, SheetForm, SheetInput } from "@/components/wallet/SheetForm";
import { CodeDisc, CodeDonePane } from "@/components/withdrawal-code/CodeParts";
import { useBackHandler, type BackHandlerRef } from "@/components/withdrawal-code/CreateCodeFlow";
import { plainErrorMessage, readCodeFailure } from "@/components/withdrawal-code/codeErrors";
import { announcePolite } from "@/components/withdrawal-code/codeRules";
import { useSingleFlight } from "@/components/withdrawal-code/useCodeEntry";
import { useCodeLayout } from "@/components/withdrawal-code/useCodeLayout";
import { WITHDRAWAL_CODE_STATUS_KEY, useAskWithdrawalCodeSupport } from "@/hooks/useWithdrawalCode";
import { ROW_INSET, SHEET_BODY_MAX_WIDTH } from "@/hooks/useWalletLayout";
import { useLanguage } from "@/localization/LanguageProvider";
import { theme } from "@/theme";
import { dateLabel } from "@/utils/walletDates";
import type { WithdrawalCodeStatus } from "@/types/withdrawal-code";

/** The server's own limit (backend ask-support.dto.ts). */
const CONTACT_MAX = 100;

interface Props {
  /** Back to the code entry the customer came from. */
  onBack: () => void;
  /** "Done" after asking: closes the whole sheet. */
  onDone: () => void;
  /** Staff have already removed the code: the host opens "Create code". */
  onNotSet: () => void;
  backRef?: BackHandlerRef;
}

/**
 * "Forgot code?": asks staff for a new code, the only way to one without the
 * old code. They check that it is really the customer, then accept or reject
 * the request, and a notification says which. Someone who has already asked
 * sees when they did.
 */
export function ForgotCodePage({ onBack, onDone, onNotSet, backRef }: Props) {
  const { t, language } = useLanguage();
  const w = t.withdrawalCode;
  const { compact } = useCodeLayout();
  const queryClient = useQueryClient();
  const ask = useAskWithdrawalCodeSupport();
  const once = useSingleFlight();
  const [askedAt, setAskedAt] = useState(
    () => queryClient.getQueryData<WithdrawalCodeStatus>(WITHDRAWAL_CODE_STATUS_KEY)?.supportAskedAt,
  );
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);

  const goBack = () => {
    if (!ask.isPending) onBack();
  };
  useBackHandler(backRef, goBack);

  useEffect(() => {
    announcePolite(askedAt ? w.askedTitle : w.askTitle);
    // Said when the page opens and when it turns into "Request sent".
  }, [askedAt]);

  const send = async () => {
    setError(null);
    try {
      const status = await ask.mutateAsync(contact);
      setAskedAt(status.supportAskedAt);
    } catch (err) {
      if (readCodeFailure(err)?.kind === "notSet") return onNotSet();
      const message = plainErrorMessage(err, t, w.askError);
      setError(message);
      announcePolite(message);
    }
  };

  return (
    <View style={styles.fill}>
      <FlowHeader
        title={w.forgotHeader}
        leading="back"
        onClose={goBack}
        closeLabel={t.common.back}
        closeDisabled={ask.isPending}
      />
      {askedAt ? (
        <CodeDonePane
          title={w.askedTitle}
          body={w.askedBody.replace("{date}", dateLabel(askedAt, language))}
          onDone={onDone}
        />
      ) : (
        <SheetForm
          contentStyle={styles.form}
          actionStyle={flowActionBar}
          actionPassThrough
          action={
            <FlowActionBar contentStyle={styles.narrow}>
              {error ? <ErrorNotice message={error} /> : null}
              <FlowButton
                title={w.sendRequest}
                variant="play"
                onPress={() => {
                  void once(send);
                }}
                loading={ask.isPending}
              />
            </FlowActionBar>
          }
        >
          <Rise>
            <View style={styles.intro}>
              {compact ? null : <CodeDisc glyph="shieldLock" size={56} />}
              <ThemedText
                variant="title"
                accessibilityRole="header"
                style={[styles.center, !compact && styles.titleGap]}
              >
                {w.askTitle}
              </ThemedText>
              <ThemedText variant="body" style={[styles.center, styles.body]}>
                {w.askBody}
              </ThemedText>
            </View>
            <FlowLabel>{w.contactLabel}</FlowLabel>
            <SheetInput
              value={contact}
              onChangeText={setContact}
              placeholder={w.contactPlaceholder}
              accessibilityLabel={w.contactLabel}
              maxLength={CONTACT_MAX}
              autoCorrect={false}
              returnKeyType="done"
              editable={!ask.isPending}
            />
          </Rise>
        </SheetForm>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  narrow: { width: "100%", maxWidth: SHEET_BODY_MAX_WIDTH, alignSelf: "center" },
  /** As far under the header as the code pages start. */
  form: {
    width: "100%",
    maxWidth: SHEET_BODY_MAX_WIDTH,
    alignSelf: "center",
    paddingTop: theme.spacing.lg,
    paddingHorizontal: ROW_INSET,
  },
  intro: { alignItems: "center", paddingBottom: 28 },
  center: { textAlign: "center" },
  titleGap: { marginTop: theme.spacing.md },
  body: { marginTop: theme.spacing.sm, maxWidth: 330, color: theme.colors.textMuted },
});
