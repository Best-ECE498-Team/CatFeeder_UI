import { useStatusAnnouncement } from "./useStatusAnnouncement";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { analysisEndpoint, requestAnalysis, type Capture, type Observations } from "../services/bowlAnalysis";
import { FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederButton, FeederCard } from "./feederPrimitives";

export function BowlAnalysis({ feederId, token }: { feederId: string; token: string }) {
  const { design } = useFeederTheme();
  const [capture, setCapture] = useState<Capture>();
  const [result, setResult] = useState<Observations>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useStatusAnnouncement(message || (result ? (result.uncertain ? "Analysis ready. Observations are uncertain." : "Analysis ready.")
    : capture ? "Capture available. Review the image sharing request." : ""));
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function run(consented?: Capture) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    const timeout = setTimeout(() => controller.abort(), 15_000);
    setMessage(consented ? "Analyzing capture…" : "Checking for a recent capture…");
    setCapture(undefined);
    setResult(undefined);
    try {
      const data = await requestAnalysis(feederId, token, controller.signal, consented);
      if (!data || controller.signal.aborted) throw new Error();
      if ("uncertain" in data) {
        setCapture(consented);
        setResult(data);
      }
      else setCapture(data);
      setMessage("");
    } catch {
      setMessage("Analysis unavailable. Check your connection, permissions and capture age.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setBusy(false);
    }
  }

  const reviewing = capture && !result;
  const available = analysisEndpoint() && token;
  return <FeederCard style={[design.card, design.inset]}>
    <View style={design.row}>
      <FeederIcon name="history-scan" />
      <Text accessibilityRole="header" style={[design.label, design.flexible]}>Detailed bowl analysis</Text>
    </View>
    {!available ? <Text style={design.detail}>Analysis unavailable for this connection. A secure feeder gateway is required.</Text> : <>
      {!capture && !busy ? <Text style={design.detail}>Look for a scan from the last five minutes. Checking won’t send an image.</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={[design.text, !busy && message.startsWith("Analysis unavailable") && design.error]}>{message}</Text> : null}
      {capture ? <View style={design.callout}>
        <Text style={[design.label, design.secondaryText]}>{reviewing ? "Review capture" : "Visual estimate"}</Text>
        <Text style={design.label}>{`Bowl ${capture.bowl_id} · ${new Date(capture.captured_at).toLocaleString()}`}</Text>
        {result ? <>
          {[
            ["Appearance", result.appearance.replace("_", " ")],
            ["Texture", result.texture],
            ["Amount remaining", result.remaining],
          ].map(([title, value]) => <View key={title} style={design.split}>
            <Text style={design.text}>{title}</Text>
            <Text style={design.label}>{value}</Text>
          </View>)}
          <Text accessibilityLiveRegion="polite" style={result.uncertain ? design.error : design.detail}>
            {result.uncertain ? "Observations are uncertain." : "Visual estimate only."}
          </Text>
        </> : null}
      </View> : null}
      {reviewing ? <>
        <Text style={design.text}>Send one cropped image to OpenAI GPT-5.4 mini? This analysis may incur a cost.</Text>
        <FeederButton accessibilityRole="button" style={[design.button, design.secondary]} onPress={() => {
          setCapture(undefined);
          setMessage("Upload declined. No image was sent.");
        }}><Text style={[design.buttonText, design.secondaryText]}>Decline</Text></FeederButton>
        <FeederButton accessibilityRole="button" style={design.button} onPress={() => run(capture)}>
          <Text style={[design.buttonText, { flexShrink: 1 }]}>Send crop for analysis</Text>
        </FeederButton>
      </> : <FeederButton accessibilityRole="button" accessibilityLabel="Check latest capture"
        loading={busy} disabled={busy} style={[design.button, design.secondary]}
        onPress={() => run()}><Text style={[design.buttonText, design.secondaryText, { flexShrink: 1 }]}>Check latest capture</Text></FeederButton>}
      <Text style={design.caption}>Analysis leaves the scan unchanged and never starts feeding.</Text>
    </>}
  </FeederCard>;
}
