import { useStatusAnnouncement } from "./useStatusAnnouncement";
import { Switch } from "panelui-native/components/switch";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { aiOrigin, gatewayRequest } from "../services/aiGateway";
import { FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederButton, FeederCard } from "./feederPrimitives";

const purposes = {
  routine_fallback: ["Automatic fallback", "Automatically send a cropped image when a hybrid scan is inconclusive."],
  bowl_analysis: ["Detailed bowl analysis", "Send a cropped image only after you confirm each analysis."],
  insights: ["History highlights", "Send activity counts when you request a highlight."],
  assistant: ["Feeder assistant", "Send supported questions when you ask the assistant."],
};
type Usage = {
  purpose: keyof typeof purposes; allowed: boolean; status: string; limit_nano: number | null;
  rpm: number | null; requests: number; held_nano: number; reconciled_nano: number;
};
type Settings = {
  feeder_id: string; revision: number; enabled: boolean; purposes: Usage[];
  global_limit_nano: number | null; global_rpm: number | null; minimum_reservation_nano: number | null;
};

const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const limit = (n: number | null) => n === null || count(n);
function valid(data: Settings, feederId: string) {
  return data?.feeder_id === feederId && Object.keys(data).length === 7 && count(data.revision)
    && typeof data.enabled === "boolean" && limit(data.global_limit_nano) && limit(data.global_rpm)
    && limit(data.minimum_reservation_nano) && Array.isArray(data.purposes) && data.purposes.length === 4
    && data.purposes.every(item => item && Object.keys(item).length === 8 && typeof item.purpose === "string"
      && Object.hasOwn(purposes, item.purpose) && typeof item.allowed === "boolean"
      && ["unavailable", "expired", "disabled", "exhausted", "rate_limited", "ready", "halted"].includes(item.status)
      && limit(item.limit_nano) && limit(item.rpm) && count(item.requests) && count(item.held_nano) && count(item.reconciled_nano))
    && new Set(data.purposes.map(item => item.purpose)).size === 4;
}

function dollars(nano: number | null) {
  if (nano === null) return "unavailable";
  const digits = String(nano).padStart(10, "0");
  const fraction = digits.slice(-9).replace(/0+$/, "").padEnd(2, "0");
  return "$" + digits.slice(0, -9) + "." + fraction;
}

const limits = (nano: number | null, rpm: number | null) =>
  `Limit ${dollars(nano)} · ${rpm === null ? "Rate unavailable" : rpm + " requests/min"}`;

export function AISettings({ feederId, token }: { feederId: string; token: string }) {
  const { design } = useFeederTheme();
  const [saved, setSaved] = useState<Settings>();
  const [draft, setDraft] = useState<Settings>();
  const [pending, setPending] = useState<"load" | "save" | null>(null);
  const busy = pending !== null;
  const [message, setMessage] = useState("");
  const confirmed = message === "Permissions saved.";
  const changed = !!draft && !!saved && (draft.enabled !== saved.enabled ||
    draft.purposes.some((item, i) => item.allowed !== saved.purposes[i].allowed));
  useStatusAnnouncement(message || (changed ? "Unsaved changes." : saved ? "AI settings loaded." : ""));
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function sync(save = false) {
    if (active.current || (save && !changed)) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(save ? "save" : "load");
    setMessage(save ? "Saving permissions…" : "Loading settings…");
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const body = save && draft ? { revision: draft.revision, enabled: draft.enabled,
        permissions: Object.fromEntries(draft.purposes.map(item => [item.purpose, item.allowed])) } : undefined;
      const data: Settings = await gatewayRequest("ai-settings", feederId, token, controller.signal, { body });
      if (controller.signal.aborted || !valid(data, feederId)) throw new Error();
      if (body && (data.revision !== body.revision + 1 || data.enabled !== body.enabled ||
        data.purposes.some(item => item.allowed !== body.permissions[item.purpose]))) throw new Error();
      setSaved(data);
      setDraft(data);
      setMessage(save ? "Permissions saved." : "");
    } catch {
      setSaved(undefined);
      setDraft(undefined);
      setMessage(save ? "Save unconfirmed. Refresh settings before trying again." : "AI settings unavailable. Check your connection and access.");
    } finally {
      clearTimeout(timeout);
      active.current = null;
      setPending(null);
    }
  }

  const toggle = (name: string, value: boolean, change: (enabled: boolean) => void, hint: string) =>
    <View style={[design.toolRow, { flexWrap: "wrap" }]}>
      <Text style={[design.label, design.flexible]}>{name}</Text>
      <View style={design.row}>
        <Text accessible={false} style={[design.label, value ? design.secondaryText : design.muted]}>{value ? "On" : "Off"}</Text>
        <Switch className="bg-muted-foreground" thumbClassName="bg-primary-foreground"
          accessibilityLabel={name} accessibilityHint={hint} disabled={busy} value={value} onValueChange={enabled => {
            setMessage("");
            change(enabled);
          }} />
      </View>
    </View>;
  const loadLabel = draft ? "Refresh settings" : "Load AI settings";
  return <>
    <Text accessibilityRole="header" style={design.groupTitle}>AI permissions and usage</Text>
    {!aiOrigin() || !token ? <View style={design.callout}>
      <Text style={design.detail}>AI settings unavailable for this connection. A secure feeder gateway is required.</Text>
    </View> : <>
      <FeederCard style={[design.group, { paddingHorizontal: 12, paddingBottom: 12, gap: 8 }]}>
        {!draft ? <Text style={[design.detail, { paddingTop: 12 }]}>Review what this feeder can send to OpenAI, spending limits and usage.</Text> : null}
        <FeederButton accessibilityRole="button" accessibilityLabel={loadLabel} disabled={busy} loading={pending === "load"}
          style={[design.button, design.secondary, { marginTop: 4 }]} onPress={() => sync()}>
          <Text style={[design.buttonText, design.secondaryText, { flexShrink: 1 }]}>{loadLabel}</Text>
        </FeederButton>
        {message && !confirmed && !draft ? <Text style={busy ? design.detail : design.error} accessibilityLiveRegion="polite">{message}</Text> : null}
        {draft ? <>
          <View style={[design.divider, { paddingBottom: 12 }]}>
            {toggle("Cloud AI", draft.enabled, enabled => setDraft({ ...draft, enabled }),
              "Save to apply your choices. Legacy scans are independent.")}
            <Text style={design.detail}>OpenAI requests may cost money. Saving Cloud AI off pauses all four features. Legacy scans can still send images.</Text>
          </View>
          {draft.purposes.map(item => <View key={item.purpose} style={[design.divider, { paddingBottom: 12 }]}>
            {toggle(purposes[item.purpose][0], item.allowed, allowed => setDraft({ ...draft,
              purposes: draft.purposes.map(row => row === item ? { ...row, allowed } : row) }), purposes[item.purpose][1])}
            <Text style={design.detail}>{purposes[item.purpose][1]}</Text>
          </View>)}
          <View style={design.callout}>
            <Text style={[design.label, design.numeric]}>{`USD · ${limits(draft.global_limit_nano, draft.global_rpm)}`}</Text>
            <Text style={[design.detail, design.numeric]}>Minimum hold per request · {dollars(draft.minimum_reservation_nano)}</Text>
          </View>
          {changed ? <Text style={design.detail} accessibilityLiveRegion="polite">
            {busy ? message : "Unsaved changes. Refreshing discards them."}
          </Text> : null}
          {confirmed ? <View style={[design.button, design.row, design.secondary]}>
            <FeederIcon name="connection-check" />
            <Text accessibilityLiveRegion="polite" style={[design.buttonText, design.secondaryText, { flexShrink: 1 }]}>{message}</Text>
          </View> : <FeederButton accessibilityRole="button" accessibilityLabel="Save permissions" loading={pending === "save"}
            style={[design.button, (busy || !changed) && design.disabled]}
            disabled={busy || !changed} onPress={() => sync(true)}>
            <Text style={[design.buttonText, { flexShrink: 1 }, (busy || !changed) && design.disabledText]}>Save permissions</Text>
          </FeederButton>}
        </> : null}
      </FeederCard>
      {saved ? <>
        <Text accessibilityRole="header" style={design.groupTitle}>Usage by feature</Text>
        <Text style={design.detail}>The feeder sets availability and limits. Holds cover pending or unconfirmed charges. Reconciled costs are estimates based on reported tokens.</Text>
        <FeederCard style={[design.group, { paddingHorizontal: 12, gap: 0 }]}>
          {saved.purposes.map((item, index) => <View key={item.purpose}
            style={[{ gap: 4, paddingVertical: 12 }, index < saved.purposes.length - 1 && design.divider]}>
            <View style={design.split}>
              <Text style={design.label}>{purposes[item.purpose][0]}</Text>
              <Text style={[design.label, item.status === "ready" ? design.secondaryText : item.status === "disabled" ? design.muted : design.error]}>
                {item.status.replace("_", " ")}
              </Text>
            </View>
            <Text style={[design.detail, design.numeric]}>{limits(item.limit_nano, item.rpm)}</Text>
            <Text style={[design.text, design.numeric]}>{`${item.requests} requests · Held ${dollars(item.held_nano)}`}</Text>
            <Text style={[design.text, design.numeric]}>Reconciled {dollars(item.reconciled_nano)}</Text>
          </View>)}
        </FeederCard>
      </> : null}
    </>}
  </>;
}
