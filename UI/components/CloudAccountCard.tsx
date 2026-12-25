import { isAuthError, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useCloudWorkspace } from "../state/CloudWorkspace";
import { removeInstallationNotifications } from "../services/feederNotifications";
import { cloudClient } from "../services/cloudSession";
import { type FeederTheme, useFeederStyles } from "./feederDesign";
import { FeederInput, FeederButton } from "./feederPrimitives";

export function CloudAccountCard({ hideHeading = false }: { hideHeading?: boolean } = {}) {
  return cloudClient ? <Account client={cloudClient} hideHeading={hideHeading} /> : null;
}

function accountError(error: unknown, action: "signin" | "signup" | "resend") {
  if (isAuthRetryableFetchError(error)) return "Couldn’t reach PawPlate. Check your connection and try again.";
  if (isAuthError(error)) {
    if (error.code === "invalid_credentials") return "Email or password wasn’t accepted. Use an active PawPlate account.";
    if (error.code === "email_not_confirmed") return "Confirm your email before signing in.";
    if (error.code === "weak_password") return "Choose a stronger password and try again.";
    if (error.code === "signup_disabled") return "Account creation is unavailable. Contact your PawPlate administrator.";
    if (error.code === "email_address_not_authorized") return "PawPlate can’t send email to this address. Contact your PawPlate administrator.";
    if (error.status === 429) return "Too many attempts. Wait a moment and try again.";
  }
  if (action === "signup") return "Couldn’t create an account. Check your email address and try again.";
  if (action === "resend") return "Couldn’t resend the confirmation email. Try again.";
  return "Couldn’t sign in. Try again.";
}

function Account({ client, hideHeading }: { client: SupabaseClient; hideHeading: boolean }) {
  const { design, styles } = useFeederStyles(makeStyles);
  const { session } = useCloudWorkspace();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"submit" | "resend" | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const disabled = !!busy || (!session && (!email.trim() || !password));

  async function changeSession() {
    if (disabled) return;
    setBusy("submit");
    setError("");
    setMessage("");
    try {
      if (session) {
        await removeInstallationNotifications(session.user.id);
        const result = await client.auth.signOut({ scope: "local" });
        if (result.error) throw result.error;
      } else {
        const credentials = { email: email.trim(), password };
        const result = creating ? await client.auth.signUp(credentials) : await client.auth.signInWithPassword(credentials);
        if (result.error) throw result.error;
        if (creating && !result.data.session) {
          setCreating(false);
          setConfirmationPending(true);
          setMessage("Check your email for a confirmation link. If you didn’t receive one, use Resend confirmation email.");
          return;
        }
        setCreating(false);
      }
      setEmail("");
    } catch (failure) {
      if (isAuthError(failure) && failure.code === "email_not_confirmed") setConfirmationPending(true);
      setError(session ? "Couldn’t sign out. Try again." : accountError(failure, creating ? "signup" : "signin"));
    } finally {
      setPassword("");
      setBusy(null);
    }
  }

  async function resendConfirmation() {
    if (busy || !email.trim()) return;
    setBusy("resend");
    setError("");
    setMessage("");
    try {
      const { error } = await client.auth.resend({ type: "signup", email: email.trim() });
      if (error) throw error;
      setMessage("If this account is awaiting confirmation, check your inbox and spam folder for a new link.");
    } catch (failure) {
      setError(accountError(failure, "resend"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {!hideHeading ? <Text accessibilityRole="header" style={design.groupTitle}>Account</Text> : null}
      <View style={session ? [design.card, styles.card] : styles.form}>
        {session === undefined ? <Text style={design.muted}>Restoring session…</Text> : (
          <>
            {session ? (
              <>
                <View style={[styles.identity, design.divider]}>
                  <Text style={design.label}>Feeder owner</Text>
                  <Text style={design.caption}>{session.user.email}</Text>
                </View>
              </>
            ) : (
              <>
                <Text style={design.label}>Email address</Text>
                <FeederInput accessibilityLabel="Email address" placeholder="you@example.com" style={styles.input} value={email} onChangeText={setEmail}
                  autoCapitalize="none" autoComplete="email" keyboardType="email-address" editable={!busy} />
                <Text style={design.label}>Password</Text>
                <FeederInput accessibilityLabel="Password" placeholder={creating ? "Choose a password" : "Enter your password"}
                  style={styles.input} value={password} onChangeText={setPassword} autoCapitalize="none"
                  autoComplete={creating ? "new-password" : "current-password"} secureTextEntry editable={!busy} />
              </>
            )}
            {error ? <Text style={design.error} accessibilityLiveRegion="polite">{error}</Text> : null}
            {message ? <Text style={design.text} accessibilityLiveRegion="polite">{message}</Text> : null}
            <FeederButton className="min-h-11 shadow-none opacity-100" variant={session ? "ghost" : "primary"} style={session ? styles.signOut : [design.primary, styles.submit]} disabled={disabled}
              accessibilityRole="button" onPress={() => void changeSession()}>
              <Text style={session ? styles.danger : design.buttonText}>{session ? (busy === "submit" ? "Signing out…" : "Sign out of PawPlate") : creating
                ? (busy === "submit" ? "Creating account…" : "Create account") : (busy === "submit" ? "Signing in…" : "Sign in")}</Text>
            </FeederButton>
            {!session && !creating && confirmationPending ? <FeederButton accessibilityRole="button" disabled={!!busy || !email.trim()}
              style={[design.button, design.secondary, (!!busy || !email.trim()) && design.disabled]}
              onPress={() => void resendConfirmation()}>
              <Text style={design.secondaryText}>{busy === "resend" ? "Requesting email…" : "Resend confirmation email"}</Text>
            </FeederButton> : null}
            {!session ? <FeederButton variant="secondary" style={styles.create} accessibilityRole="button" disabled={!!busy} onPress={() => {
                setCreating(!creating);
                setPassword("");
                setError("");
                setMessage("");
              }}>
              <Text style={[design.buttonText, design.secondaryText]}>{creating ? "Back to sign in" : "Create an account"}</Text>
            </FeederButton> : null}
          </>
        )}
      </View>
    </>
  );
}

const makeStyles = ({ colors }: FeederTheme) => StyleSheet.create({
  card: { paddingHorizontal: 12 },
  form: { gap: 12, marginTop: 14 },
  identity: { paddingTop: 10, paddingBottom: 6, gap: 3 },
  signOut: { paddingHorizontal: 0, justifyContent: "flex-start", minHeight: 44 },
  danger: { color: colors.danger, fontFamily: "Inter_600SemiBold", fontSize: 14 },
  submit: { marginTop: 14 },
  create: { minHeight: 48, borderRadius: 13 },
  input: {
    minHeight: 48, backgroundColor: colors.panel, fontFamily: "Inter_400Regular", paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, color: colors.ink,
  },
});
