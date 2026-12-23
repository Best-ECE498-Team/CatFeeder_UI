import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { loadCloudAccount } from "../services/cloudAccount";
import { cloudClient } from "../services/cloudSession";
import { colors, design } from "./feederDesign";

export function CloudAccountCard() {
  return cloudClient ? <Account client={cloudClient} /> : null;
}

function Account({ client }: { client: SupabaseClient }) {
  const [session, setSession] = useState<Session | null | undefined>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, [client]);

  async function changeSession() {
    setBusy(true);
    setError("");
    try {
      const result = session
        ? await client.auth.signOut({ scope: "local" })
        : await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      setEmail("");
    } catch {
      setError(session ? "Couldn’t sign out. Try again." : "Couldn’t sign in. Check your credentials and connection.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  const disabled = busy || (!session && (!email.trim() || !password));
  return (
    <>
      <Text accessibilityRole="header" style={[design.sectionTitle, design.section]}>Cloud account</Text>
      <View style={[design.card, styles.card]}>
        {session === undefined ? <Text style={design.muted}>Restoring session…</Text> : (
          <>
            {session ? (
              <>
                <Text style={design.text}>{session.user.email}</Text>
                <OwnedFeeders key={session.user.id} client={client} />
              </>
            ) : (
              <>
                <Text style={design.text}>Email</Text>
                <TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail}
                  autoCapitalize="none" autoComplete="email" keyboardType="email-address" editable={!busy} />
                <Text style={design.text}>Password</Text>
                <TextInput accessibilityLabel="Password" style={styles.input} value={password} onChangeText={setPassword}
                  autoCapitalize="none" autoComplete="current-password" secureTextEntry editable={!busy} />
              </>
            )}
            {error ? <Text style={design.error} accessibilityLiveRegion="polite">{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => void changeSession()}
              style={[design.button, disabled && design.disabled]}>
              <Text style={[design.buttonText, disabled && design.disabledText]}>
                {session ? (busy ? "Signing out…" : "Sign out") : (busy ? "Signing in…" : "Sign in")}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </>
  );
}

function OwnedFeeders({ client }: { client: SupabaseClient }) {
  const [account, setAccount] = useState<Awaited<ReturnType<typeof loadCloudAccount>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void loadCloudAccount(client).then(
      (result) => { if (current) setAccount(result); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [client, attempt]);

  if (failed) return (
    <>
      <Text accessibilityLiveRegion="polite" style={design.error}>Couldn’t load your cloud feeder activity.</Text>
      <Pressable accessibilityRole="button" style={[design.button, design.secondary]} onPress={() => {
        setFailed(false);
        setAttempt(attempt + 1);
      }}>
        <Text style={[design.buttonText, design.secondaryText]}>Retry</Text>
      </Pressable>
    </>
  );
  if (!account) return <Text accessibilityLiveRegion="polite" style={design.muted}>Loading feeders…</Text>;
  if (account.feeders.length === 0) return <Text style={design.muted}>No feeders assigned to this account.</Text>;

  return (
    <>
      <Text style={design.value}>Your feeders</Text>
      {account.feeders.map((feeder) => <Text key={feeder.id} style={design.text}>{feeder.name}</Text>)}
      <Text style={design.value}>Recent cloud activity</Text>
      {account.events.length === 0 ? <Text style={design.muted}>No recent cloud activity.</Text> : null}
      {account.events.map((event) => (
        <View key={event.id}>
          <Text style={design.text}>{event.event_type.replaceAll("_", " ")} · {event.status.replaceAll("_", " ")}</Text>
          <Text style={design.muted}>
            {account.feeders.find((feeder) => feeder.id === event.feeder_id)?.name} · {new Date(event.occurred_at).toLocaleString()}
          </Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10 },
  input: {
    minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, color: colors.ink,
  },
});
