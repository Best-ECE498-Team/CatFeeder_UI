import { useIsFocused } from "expo-router";
import type { ReactNode } from "react";
import { BottomSheet } from "panelui-native/components/bottom-sheet";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FeederIcon, useFeederTheme } from "./feederDesign";
import { FeederButton, FeederCard } from "./feederPrimitives";

type SheetProps = {
  title: string;
  open: boolean;
  busy?: boolean;
  wheelTouch?: boolean;
  onClose: () => void;
  children: ReactNode;
};

export function FeederSheet({ title, open, busy, wheelTouch, onClose, children }: SheetProps) {
  const { design } = useFeederTheme();
  const focused = useIsFocused();
  return <BottomSheet open={focused && open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
    <BottomSheet.Content dismissible={!busy && !wheelTouch} showClose={false} className="px-[18px] rounded-t-[28px]" accessibilityLabel={title} accessibilityState={{ busy }}>
      <View style={[design.row, styles.header]}>
        <Text accessibilityRole="header" style={[design.screenTitle, styles.title]}>{title}</Text>
        {!busy ? <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
          <Text style={[design.label, design.secondaryText]}>Close</Text>
        </Pressable> : null}
      </View>
      <BottomSheet.Body scrollEnabled={!wheelTouch} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {children}
      </BottomSheet.Body>
    </BottomSheet.Content>
  </BottomSheet>;
}

export function ConfirmFeed({ position, disabled, onConfirm, onCancel, detail, food }: {
  position: number; detail?: string; food?: string; disabled: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const { design } = useFeederTheme();
  return <>
    <FeederCard style={[design.card, styles.card]}>
      <View style={[design.row, design.divider, styles.summary]}>
        <BowlIcon position={position} />
        <View style={styles.info}>
          <Text style={design.groupTitle}>{`Bowl ${position} · ${food ?? "Simulator"}`}</Text>
          {detail ? <Text style={[design.detail, design.secondaryText]}>{detail}</Text> : null}
        </View>
      </View>
      <Text style={[design.label, { fontSize: 16, lineHeight: 21 }]}>Send one feeding request?</Text>
      <Text style={design.text}>The feeder checks the bowl and safety conditions before serving.</Text>
    </FeederCard>
    {disabled ? <Text accessibilityRole="alert" style={design.error}>Feeding unavailable. Check the connection and bowl status.</Text> : null}
    <FeederButton variant="primary" style={design.primary} disabled={disabled} accessibilityRole="button"
      onPress={() => { if (!disabled) onConfirm(); }}><Text style={design.buttonText}>Confirm feed</Text></FeederButton>
    <FeederButton variant="secondary" style={styles.cancel} accessibilityRole="button" onPress={onCancel}><Text style={[design.buttonText, design.secondaryText]}>Cancel</Text></FeederButton>
  </>;
}

export function BowlIcon({ position }: { position: number }) {
  const { colors, design } = useFeederTheme();
  return <View style={[design.iconTile, styles.icon, position === 1 && { backgroundColor: colors.peach },
    position === 3 && { backgroundColor: colors.background }]}>
    <FeederIcon name={position === 1 ? "overview-bowl-1" : position === 3 ? "overview-bowl-3" : "overview-bowl-2"} size={26} />
  </View>;
}

const styles = StyleSheet.create({
  header: { paddingBottom: 10 },
  close: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
  title: { flex: 1, fontSize: 23 },
  icon: { width: 45, height: 45 },
  cancel: { minHeight: 48 },
  card: { padding: 14, gap: 10 },
  info: { flex: 1, gap: 4 },
  summary: { paddingBottom: 10 },
  body: { gap: 12, paddingBottom: 16 },
});
