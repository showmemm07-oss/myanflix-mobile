import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { BusyDots } from "@/components/ui/BusyDots";
import { InlineError } from "@/components/wallet/InlineError";
import { FlowHeader } from "@/components/wallet/MoneyFlow";
import { ChangeCodeFlow } from "@/components/withdrawal-code/ChangeCodeFlow";
import { CodeDonePane } from "@/components/withdrawal-code/CodeParts";
import { CreateCodeFlow } from "@/components/withdrawal-code/CreateCodeFlow";
import { ForgotCodePage } from "@/components/withdrawal-code/ForgotCodePage";
import { announcePolite, lockEnd } from "@/components/withdrawal-code/codeRules";
import { plainErrorMessage } from "@/components/withdrawal-code/codeErrors";
import { WITHDRAWAL_CODE_STATUS_KEY, useFetchWithdrawalCodeStatus } from "@/hooks/useWithdrawalCode";
import { ROW_INSET, SHEET_BODY_MAX_WIDTH } from "@/hooks/useWalletLayout";
import { useLanguage } from "@/localization/LanguageProvider";
import { theme } from "@/theme";
import type { WithdrawalCodeStatus } from "@/types/withdrawal-code";

interface Props {
  visible: boolean;
  onClose: () => void;
}

type Mode =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "create" }
  | { kind: "change"; lockedUntil: number | null }
  | { kind: "forgot" }
  | { kind: "done"; title: string; body: string };

/** The pages draw their own header; the sheet's drag strip stays empty. */
const NO_HEADER = <View />;

/** The fresh status's lock as the change pages need it. */
const lockOf = (status: WithdrawalCodeStatus | undefined) =>
  status?.lockedUntil ? lockEnd(status.lockedUntil) : null;

/**
 * Profile › Account › "Withdrawal code" (D0–D4 of the approved flow): the
 * same full-height pages the withdraw flow uses, from a fresh status read on
 * every open — "Create code" (new + confirm, then saved) when the account
 * has none, otherwise "Change code" (current → new → confirm → "Code
 * changed"), with "Forgot code?" on the current-code page to ask staff for a
 * new one. No withdrawal happens here.
 *
 * Every page lives only while the sheet is open: closing drops them after
 * the close animation, and with them every digit typed.
 */
export function WithdrawalCodeSheet({ visible, onClose }: Props) {
  const { t } = useLanguage();
  const w = t.withdrawalCode;
  const queryClient = useQueryClient();
  const fetchStatus = useFetchWithdrawalCodeStatus();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const backRef = useRef<(() => void) | null>(null);
  /** Bumped by every load and every close, so a late answer never lands on a newer state. */
  const loadId = useRef(0);

  const load = async () => {
    const id = ++loadId.current;
    setMode({ kind: "loading" });
    try {
      const status = await fetchStatus();
      if (id !== loadId.current) return;
      setMode(status.hasCode ? { kind: "change", lockedUntil: lockOf(status) } : { kind: "create" });
    } catch (err) {
      if (id !== loadId.current) return;
      setMode({ kind: "error", message: plainErrorMessage(err, t, w.statusError) });
    }
  };

  useEffect(() => {
    if (visible) void load();
    // Only an open starts a read; `load` is a fresh function every render.
  }, [visible]);

  const close = () => {
    const id = ++loadId.current;
    onClose();
    // After the sheet's close animation, so the page does not visibly empty
    // first — unless it was opened again meanwhile (a new load bumped the id).
    setTimeout(() => {
      if (loadId.current === id) setMode({ kind: "loading" });
    }, 250);
  };

  /** Android's back: a page steps back the way its own back button does. */
  const handleRequestClose = () => {
    if (backRef.current) backRef.current();
    else close();
  };

  const finish = (title: string, body: string) => {
    setMode({ kind: "done", title, body });
    announcePolite(title);
  };

  /**
   * Back from the forgot page: the change pages, with whatever lock the
   * server last reported (a LOCKED answer writes it into the cached status).
   */
  const backToChange = () => {
    const status = queryClient.getQueryData<WithdrawalCodeStatus>(WITHDRAWAL_CODE_STATUS_KEY);
    setMode({ kind: "change", lockedUntil: lockOf(status) });
  };

  const plainHeader = <FlowHeader title={w.title} onClose={close} closeLabel={t.common.close} />;

  let body;
  switch (mode.kind) {
    case "loading":
      body = (
        <View style={styles.fill}>
          {plainHeader}
          <View style={styles.center} accessible accessibilityLabel={t.common.loading}>
            <BusyDots color={theme.colors.textMuted} />
          </View>
        </View>
      );
      break;
    case "error":
      body = (
        <View style={styles.fill}>
          {plainHeader}
          <View style={[styles.narrow, styles.errorBox]}>
            <InlineError
              message={mode.message}
              onRetry={() => {
                void load();
              }}
            />
          </View>
        </View>
      );
      break;
    case "create":
      body = (
        <CreateCodeFlow
          finishLabel={w.saveCode}
          finishVariant="play"
          onLeave={close}
          onCreated={async () => {
            finish(w.createdTitle, w.createBody);
            return null;
          }}
          onAlreadySet={() => {
            void load();
          }}
          backRef={backRef}
        />
      );
      break;
    case "change":
      body = (
        <ChangeCodeFlow
          initialLockedUntil={mode.lockedUntil}
          onLeave={close}
          onForgot={() => setMode({ kind: "forgot" })}
          onChanged={() => finish(w.changedTitle, w.changedBody)}
          onNotSet={() => setMode({ kind: "create" })}
          backRef={backRef}
        />
      );
      break;
    case "forgot":
      body = (
        <ForgotCodePage
          onBack={backToChange}
          onDone={close}
          onNotSet={() => setMode({ kind: "create" })}
          backRef={backRef}
        />
      );
      break;
    case "done":
      body = (
        <View style={styles.fill}>
          <FlowHeader onClose={close} closeLabel={t.common.close} />
          <CodeDonePane title={mode.title} body={mode.body} onDone={close} />
        </View>
      );
      break;
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleRequestClose}
      fullScreen
      header={NO_HEADER}
      closeLabel={t.common.close}
    >
      {body}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  narrow: { width: "100%", maxWidth: SHEET_BODY_MAX_WIDTH, alignSelf: "center" },
  errorBox: { paddingTop: theme.spacing.lg, paddingHorizontal: ROW_INSET },
});
