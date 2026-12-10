/** Small shared pieces for the support screens. */
import React from "react";
import { View } from "react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";
import type { SupportCategory, SupportStatus } from "@/services/api/support.api";

export const CATEGORY_LABEL: Record<SupportCategory, string> = {
  report_ride: "Ride report",
  support: "Support",
  complaint: "Complaint",
  bug_report: "Bug report",
};

export function StatusPill({ status }: { status: SupportStatus }) {
  const { theme } = useTheme();
  const map: Record<SupportStatus, { label: string; bg: string; fg: string }> = {
    open: { label: "Waiting for Support", bg: theme.surfaceAlt, fg: theme.muted },
    answered: { label: "Support replied", bg: theme.primarySoft ?? theme.surfaceAlt, fg: theme.primary },
    resolved: { label: "Resolved", bg: theme.successSoft ?? theme.surfaceAlt, fg: theme.success ?? theme.text },
    closed: { label: "Closed", bg: theme.surfaceAlt, fg: theme.muted },
  };
  const m = map[status] ?? map.open;
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: m.bg }}>
      <AppText size={11} weight="semibold" color={m.fg}>
        {m.label}
      </AppText>
    </View>
  );
}

export const when = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
