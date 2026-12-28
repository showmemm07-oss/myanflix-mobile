import { requireOptionalNativeModule, type NativeModule } from "expo";

/**
 * Google's own sign-in window on Android (modules/google-login). It hands back
 * an ID token signed by Google; the server verifies it and decides whose
 * account it is, so nothing here is trusted.
 */
declare class GoogleLoginModule extends NativeModule {
  signIn(serverClientId: string): Promise<string | null>;
  signOut(): Promise<void>;
}

const native = requireOptionalNativeModule<GoogleLoginModule>("MyanFlixGoogleLogin");

/**
 * The WEB client ID, the same value the server and the website use: Google puts
 * it in the token as the audience, and the server accepts no other. The Android
 * client in Google's console is matched by package name and signing key alone.
 */
const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";

export type GoogleLoginProblem = "failed" | "noAccount" | "unavailable";

export class GoogleLoginError extends Error {
  problem: GoogleLoginProblem;

  constructor(problem: GoogleLoginProblem) {
    super(`Google sign-in: ${problem}`);
    this.name = "GoogleLoginError";
    this.problem = problem;
  }
}

/** The codes GoogleLoginModule.kt throws; anything else is a plain failure. */
const PROBLEMS: Record<string, GoogleLoginProblem> = {
  ERR_GOOGLE_NO_ACCOUNT: "noAccount",
  ERR_GOOGLE_UNAVAILABLE: "unavailable",
};

/**
 * The customer picks a Google account. Null when they close the window. Expo Go
 * and iOS do not have the native part, so there it is "unavailable".
 */
export async function pickGoogleAccount(): Promise<string | null> {
  if (!native || !clientId) throw new GoogleLoginError("unavailable");
  try {
    return await native.signIn(clientId);
  } catch (err) {
    throw new GoogleLoginError(PROBLEMS[(err as { code?: string }).code ?? ""] ?? "failed");
  }
}

/** On sign-out, so Google offers every account again next time. Best effort. */
export function forgetGoogleAccount(): void {
  native?.signOut().catch(() => {});
}
