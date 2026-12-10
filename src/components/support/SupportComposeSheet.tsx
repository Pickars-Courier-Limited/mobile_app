/**
 * Bottom sheet to report a ride or message Pickars Support.
 * Creates a support ticket (support admins are notified by email + push) and
 * hands the new ticket back so the caller can open the conversation.
 */
import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { AppBottomModal } from "@/components/modals/AppBottomModal";
import { AppText } from "@/components/texts/AppText";
import { Chip, Field, PillButton } from "@/components/ui/kit";
import { useTheme } from "@/contexts/ThemeContext";
import { apiMessage, supportApi, type SupportCategory, type SupportTicket } from "@/services/api/support.api";

const REPORT_REASONS = ["Rider was rude", "Late delivery", "Package damaged", "Item missing", "Wrong charge", "Safety concern", "Other"];
const SUPPORT_REASONS = ["Payment", "Refund", "My account", "App problem", "Other"];

const COPY: Record<SupportCategory, { title: string; sub: string; placeholder: string }> = {
  report_ride: { title: "Report this ride", sub: "Tell us what went wrong. Our support team will get back to you.", placeholder: "What happened?" },
  support: { title: "Message Support", sub: "Ask us anything — we usually reply within a few hours.", placeholder: "How can we help?" },
  complaint: { title: "Make a complaint", sub: "We take every complaint seriously.", placeholder: "Describe the problem" },
  bug_report: { title: "Report a bug", sub: "Tell us what went wrong in the app.", placeholder: "What happened?" },
};

export function SupportComposeSheet({
  visible,
  onClose,
  category,
  rideId,
  trackingCode,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  category: SupportCategory;
  rideId?: string;
  trackingCode?: string | null;
  onCreated?: (ticket: SupportTicket) => void;
}) {
  const { theme } = useTheme();
  const [reason, setReason] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setReason(null);
      setText("");
      setError(null);
    }
  }, [visible, category]);

  const reasons = category === "report_ride" ? REPORT_REASONS : SUPPORT_REASONS;
  const copy = COPY[category];

  const send = async () => {
    if (text.trim().length < 2) {
      setError("Please write a short message.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ticket = await supportApi.create({ category, rideId, reason: reason ?? undefined, message: text.trim() });
      onClose();
      onCreated?.(ticket);
    } catch (e) {
      setError(apiMessage(e, "Couldn't send your message. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBottomModal visible={visible} onClose={onClose} scroll={false}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>
        <AppText size={20} weight="bold" color={theme.text}>
          {copy.title}
        </AppText>
        <AppText size={13} color={theme.muted} style={{ marginTop: 4, marginBottom: 14 }}>
          {copy.sub}
          {trackingCode ? `  ·  Order ${trackingCode}` : ""}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          {reasons.map((r) => (
            <Chip key={r} label={r} on={reason === r} onPress={() => setReason(reason === r ? null : r)} />
          ))}
        </View>
        <Field
          value={text}
          onChangeText={setText}
          placeholder={copy.placeholder}
          multiline
          maxLength={2000}
          style={{ minHeight: 96, textAlignVertical: "top" }}
          error={error}
        />
        <PillButton title={busy ? "Sending…" : "Send to Support"} onPress={send} loading={busy} />
      </ScrollView>
    </AppBottomModal>
  );
}
