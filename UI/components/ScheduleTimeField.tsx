import { TimePicker } from "panelui-native/components/time-picker";
import { ToggleButton, ToggleButtonGroup } from "panelui-native/components/toggle-button";
import { StyleSheet, Text, View } from "react-native";
import { SCHEDULE_TIME } from "../services/pawplateApi";
import { useFeederTheme } from "./feederDesign";
import { FeederInput } from "./feederPrimitives";

export type TimeMode = "keyboard" | "wheel" | "scrolling";

type Props = {
  value: string;
  mode: TimeMode;
  disabled: boolean;
  timezone?: string;
  onChange: (time: string) => void;
  onModeChange: (mode: TimeMode) => void;
  onInvalid: (message: string) => void;
};

export function ScheduleTimeField({ value, mode, disabled, timezone, onChange, onModeChange, onInvalid }: Props) {
  const { colors, design } = useFeederTheme();
  // The schedule owns the wall time. Converting through Date would apply the phone's time zone.
  const time = value.trim().replace(/^(\d):/, "0$1:");
  const valid = SCHEDULE_TIME.test(time);
  const wheel = mode !== "keyboard" && valid;
  const [hour, minute] = time.split(":").map(Number);

  function selectMode([next]: string[]) {
    if (disabled || (next !== "wheel" && next !== "keyboard")) return;
    if (next === "wheel") {
      if (time && !valid) {
        onInvalid("Enter a time such as 09:30, or clear the field to use the wheel.");
        return;
      }
      onChange(time || "08:00");
    }
    onModeChange(next);
  }

  return <View style={styles.field}>
    <View style={[design.row, styles.heading]}>
      <Text style={[design.label, styles.label]}>Daily time (24-hour){timezone ? ` · ${timezone}` : ""}</Text>
      {valid && <Text style={[design.value, styles.digits, { color: colors.teal }]}>{time}</Text>}
    </View>
    <ToggleButtonGroup accessibilityLabel="Time entry" selectionMode="single" disabled={disabled}
      className="gap-2" value={[wheel ? "wheel" : "keyboard"]} onValueChange={selectMode}>
      <ToggleButton id="wheel" className="flex-1 h-auto min-h-11 px-2 rounded-md" selectedClassName="border-primary">Wheel</ToggleButton>
      <ToggleButton id="keyboard" className="flex-1 h-auto min-h-11 px-2 rounded-md" selectedClassName="border-primary">Keyboard</ToggleButton>
    </ToggleButtonGroup>
    {wheel ? (
      // Keep a downward swipe on the wheel from dragging the sheet or scrolling its body.
      <View onTouchStart={() => onModeChange("scrolling")} onTouchEnd={() => onModeChange("wheel")}
        onTouchCancel={() => onModeChange("wheel")}>
        <TimePicker presentation="inline" layout="wheel" hourCycle={24} minuteStep={1}
          className="self-center max-w-full" disabled={disabled} value={{ hour, minute }}
          onValueChange={(next) => onChange(`${String(next.hour).padStart(2, "0")}:${String(next.minute).padStart(2, "0")}`)} />
      </View>
    ) : (
      <FeederInput accessibilityLabel="Daily time in 24-hour HH:MM format" placeholder="HH:MM"
        placeholderTextColor={colors.muted} style={[design.label, styles.digits, { backgroundColor: colors.panel, borderColor: colors.teal }]} maxLength={5}
        autoFocus={valid} autoCorrect={false} autoCapitalize="none" keyboardType="numbers-and-punctuation" returnKeyType="done"
        editable={!disabled} value={value} onChangeText={onChange} />
    )}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  heading: { justifyContent: "space-between", flexWrap: "wrap" },
  label: { flexShrink: 1, fontSize: 14 },
  digits: { fontVariant: ["tabular-nums"], fontSize: 16 },
});
