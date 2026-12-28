package com.myanflix.googlelogin

import android.content.Context
import android.content.MutableContextWrapper
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.Credential
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailabilityLight
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * "Continue with Google" on Android. It opens Google's own window and hands back
 * the ID token Google signed; who that is, is decided by the server, which
 * verifies the token itself.
 */
class GoogleLoginModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MyanFlixGoogleLogin")

    // Null: the customer closed Google's window, which is not an error.
    AsyncFunction("signIn") Coroutine { serverClientId: String ->
      return@Coroutine withContext(Dispatchers.Main) { signIn(serverClientId) }
    }

    // Google asks for this on sign-out, so the next sign-in may use another account.
    AsyncFunction("signOut") Coroutine { ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    }
  }

  private suspend fun signIn(serverClientId: String): String? {
    val activity = appContext.throwingActivity
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).build())
      .build()
    try {
      // The wrapper keeps a rotated screen from leaking (Google's own advice).
      val result = CredentialManager.create(activity).getCredential(MutableContextWrapper(activity), request)
      return idToken(result.credential)
    } catch (error: GetCredentialException) {
      // Type and reason only; neither carries the token or the account.
      Log.w(TAG, "${error.type}: ${error.errorMessage}")
      // Google also calls it "cancelled" when it refuses the app itself
      // ("Account reauth failed": wrong package name, signing key or client ID).
      val refused = error.errorMessage?.contains("reauth", ignoreCase = true) == true
      if (error is GetCredentialCancellationException && !refused) return null
      throw CodedException(codeFor(error, activity), "Google sign-in did not finish", error)
    }
  }

  private fun idToken(credential: Credential): String {
    // Two names for the same thing, depending on the Google Play services version.
    val isGoogle = credential is CustomCredential && (
      credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL ||
        credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL
      )
    if (!isGoogle) throw CodedException(FAILED, "Google returned another kind of sign-in", null)
    return GoogleIdTokenCredential.createFrom(credential.data).idToken
  }

  private fun codeFor(error: GetCredentialException, context: Context) = when {
    // Checked first: newer Huawei phones have no Google at all, yet Android
    // reports the same "no credential" as for a phone without a Google account.
    !hasGoogle(context) -> UNAVAILABLE
    error is NoCredentialException -> NO_ACCOUNT
    else -> FAILED
  }

  private fun hasGoogle(context: Context) =
    GoogleApiAvailabilityLight.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS

  private companion object {
    const val TAG = "MyanFlixGoogleLogin"

    // Read by src/services/google-login.ts.
    const val NO_ACCOUNT = "ERR_GOOGLE_NO_ACCOUNT"
    const val UNAVAILABLE = "ERR_GOOGLE_UNAVAILABLE"
    const val FAILED = "ERR_GOOGLE_FAILED"
  }
}
