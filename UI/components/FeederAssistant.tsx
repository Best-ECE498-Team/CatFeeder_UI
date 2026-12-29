import { useStatusAnnouncement } from "./useStatusAnnouncement";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { gatewayRequest, UnsupportedQuestion } from "../services/aiGateway";
import { FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederButton, FeederInput } from "./feederPrimitives";

export function FeederAssistant({ feederId, days, token }: { feederId: string; days: number; token: string }) {
  const { design, colors } = useFeederTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [response, setResponse] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [busy, setBusy] = useState(false);
  useStatusAnnouncement(open ? announcement : "");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const question = draft.trim();
  const disabled = busy || !!response || !question || question.length > 160;

  async function send() {
    if (disabled || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setAnnouncement("");
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const data = await gatewayRequest("feeder-question", feederId, token, controller.signal, {
        body: { days, question, request_id: randomUUID(), consent: true },
      });
      if (controller.signal.aborted || data?.feeder_id !== feederId || data.days !== days ||
        typeof data.stale !== "boolean" || typeof data.as_of !== "string" || !Number.isFinite(Date.parse(data.as_of)) ||
        typeof data.answer !== "string" || !data.answer.trim() || data.answer.length > 1000) throw new Error();
      setAnnouncement(data.stale ? "Answer available. Records may be stale." : "Answer available.");
      setResponse(`${data.answer}\nAs of ${new Date(data.as_of).toLocaleString()}${data.stale ? " · Records may be stale." : ""}`);
    } catch (error) {
      setAnnouncement(error instanceof UnsupportedQuestion ? "This question is unsupported." : "Answer unavailable.");
      setResponse(error instanceof UnsupportedQuestion
        ? "This assistant is read-only. It cannot perform actions or answer that question. Try an example above."
        : "Answer unavailable. Check your connection and AI permissions. Edit the question to try again.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  function edit(value: string) {
    setDraft(value);
    setResponse("");
    setAnnouncement("");
  }

  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={design.toolRow}>
      <FeederIcon name="paw" />
      <Text style={[design.label, design.flexible]}>{open ? "Hide assistant" : "Ask about this feeder"}</Text>
      <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><FeederIcon name="chevron-right" size={16} /></View>
    </Pressable>
    {open ? <View style={{ gap: 12, paddingBottom: 12 }}>
      <Text style={design.detail}>Read-only · {days === 1 ? "Past 24 hours" : `Past ${days} days`}</Text>
      <View style={design.split}>
        {[
          ["Bowl contents", "What is in bowl 2?"],
          ["Completed feeds", "How many feeds were completed?"],
          ["Schedules", "What schedules are enabled?"],
          ["Connection", "Is the feeder online?"],
        ].map(([title, example]) => <FeederButton key={title} accessibilityRole="button" disabled={busy}
          accessibilityHint={`Fills in “${example}” for review without sending.`}
          style={[design.button, design.secondary, design.flexible]} onPress={() => edit(example)}>
          <Text style={[design.label, design.secondaryText, { flexShrink: 1, textAlign: "center" }]}>{title}</Text>
        </FeederButton>)}
      </View>
      <FeederInput accessibilityLabel="Question about this feeder" placeholder="Choose a topic or type a question" maxLength={160}
        multiline numberOfLines={3} placeholderTextColor={colors.muted}
        style={[design.text, { minHeight: 80, textAlignVertical: "top", padding: 12, borderColor: colors.border, backgroundColor: colors.background }]}
        value={draft} editable={!busy} onChangeText={edit} />
      <View style={design.split}>
        <Text style={[design.detail, design.flexible]}>Sending a supported question to OpenAI may incur a cost.</Text>
        <Text style={[design.caption, design.numeric]}>{draft.length}/160</Text>
      </View>
      <FeederButton accessibilityRole="button" accessibilityLabel="Send question" loading={busy} disabled={disabled} onPress={send}
        style={[design.button, disabled && design.disabled]}>
        <Text style={[design.buttonText, { flexShrink: 1 }, disabled && design.disabledText]}>Send question</Text>
      </FeederButton>
      {busy ? <Text accessibilityLiveRegion="polite" style={design.detail}>Checking records…</Text> : null}
      {response ? <View style={design.callout}>
        <Text accessibilityRole="header" style={[design.label, design.secondaryText]}>{announcement.startsWith("Answer available") ? "Feeder records" : "Unable to answer"}</Text>
        <Text selectable accessibilityLiveRegion="polite" style={design.text}>{response}</Text>
      </View> : null}
    </View> : null}
  </View>;
}
