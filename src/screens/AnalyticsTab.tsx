import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AnimatedBrandLogo } from "../components/AnimatedBrandLogo.tsx";
import type { MediaPlatform } from "../domain/mediaTypes.ts";
import { colors, fonts, radii, spacing, tabularNums } from "../theme/tokens.ts";

export type CircuitState = "closed" | "open" | "half-open";

export type CircuitStatesMap = Record<MediaPlatform, CircuitState>;

export interface AnalyticsEventItem {
  id: string;
  level: "info" | "warn" | "error";
  category: "experience" | "technical";
  message: string;
  timestamp: string;
  platform?: MediaPlatform;
}

export interface AnalyticsSummary {
  experiencesCount: number;
  errorsCount: number;
  successCount?: number;
}

interface AnalyticsTabProps {
  events?: AnalyticsEventItem[];
  summary?: AnalyticsSummary;
  circuitStates?: Partial<CircuitStatesMap>;
  extractorVersion?: string | null;
  updatingYtDlp: boolean;
  updateMessage?: string | null;
  updateError?: string | null;
  onUpdateYtDlp: () => void;
  onCopyDiagnostics?: () => void;
  onClearLogs?: () => void;
  telemetryEnabled?: boolean;
  telemetryEndpoint?: string;
  telemetryPendingCount?: number;
  syncingTelemetry?: boolean;
  telemetryStatusMessage?: string | null;
  onToggleTelemetry?: (enabled: boolean) => void;
  onChangeTelemetryEndpoint?: (url: string) => void;
  onSyncTelemetry?: () => void;
  checkingAppUpdate?: boolean;
  appUpdateMessage?: string | null;
  onCheckAppUpdate?: () => void;
}

const SERVICES: { id: MediaPlatform; label: string }[] = [
  { id: "tiktok", label: "TikTok" },
  { id: "twitter", label: "Twitter / X" },
  { id: "youtube", label: "YouTube" },
  { id: "instagram", label: "Instagram" },
];

function getCircuitMeta(state: CircuitState): {
  label: string;
  color: string;
  borderColor: string;
  icon: "shield-checkmark-outline" | "warning-outline" | "alert-circle-outline";
} {
  switch (state) {
    case "open":
      return {
        label: "Instável no momento",
        color: colors.dangerText,
        borderColor: colors.danger,
        icon: "alert-circle-outline",
      };
    case "half-open":
      return {
        label: "Verificando...",
        color: colors.warningText,
        borderColor: colors.warning,
        icon: "warning-outline",
      };
    default:
      return {
        label: "Operacional",
        color: colors.primaryOnTint,
        borderColor: colors.primary,
        icon: "shield-checkmark-outline",
      };
  }
}

function formatLocalTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function AnalyticsTab({
  events = [],
  summary = { experiencesCount: 0, errorsCount: 0 },
  circuitStates = {},
  extractorVersion = null,
  updatingYtDlp,
  updateMessage = null,
  updateError = null,
  onUpdateYtDlp,
  onCopyDiagnostics,
  onClearLogs,
  telemetryEnabled = false,
  telemetryEndpoint = "",
  telemetryPendingCount = 0,
  syncingTelemetry = false,
  telemetryStatusMessage = null,
  onToggleTelemetry,
  onChangeTelemetryEndpoint,
  onSyncTelemetry,
  checkingAppUpdate = false,
  appUpdateMessage = null,
  onCheckAppUpdate,
}: AnalyticsTabProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [endpointFocused, setEndpointFocused] = useState(false);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.title}>Saúde & Ajustes</Text>
          <Text style={styles.subtitle}>
            Disponibilidade das plataformas e atualizações do aplicativo.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Plataformas suportadas</Text>
          {SERVICES.map((service) => {
            const state: CircuitState = circuitStates[service.id] ?? "closed";
            const meta = getCircuitMeta(state);
            return (
              <View key={service.id} style={styles.serviceRow}>
                <View style={styles.serviceLeft}>
                  <Ionicons name={meta.icon} size={18} color={meta.color} />
                  <Text style={styles.serviceName}>{service.label}</Text>
                </View>
                <View
                  style={[
                    styles.stateBadge,
                    { borderColor: meta.borderColor },
                  ]}
                >
                  <Text style={[styles.stateText, { color: meta.color }]}>
                    {meta.label}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <View style={styles.extractorHeader}>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Motor de captura</Text>
              <Text style={[styles.versionText, tabularNums]}>
                {extractorVersion
                  ? `Versão atual: ${extractorVersion}`
                  : "Versão verificada sob demanda"}
              </Text>
            </View>
          </View>

          {updateError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{updateError}</Text>
            </View>
          ) : null}

          {updateMessage ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{updateMessage}</Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Atualizar motor de captura"
            disabled={updatingYtDlp}
            onPress={onUpdateYtDlp}
            style={({ pressed }) => [
              styles.primaryBtn,
              updatingYtDlp && styles.btnDisabled,
              pressed && styles.pressed,
            ]}
          >
            {updatingYtDlp ? (
              <AnimatedBrandLogo variant="inline" size={18} loop />
            ) : (
              <View style={styles.btnContent}>
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={colors.primaryText}
                />
                <Text style={styles.primaryBtnText}>
                  Atualizar motor de captura
                </Text>
              </View>
            )}
          </Pressable>

          {onCheckAppUpdate ? (
            <View style={styles.storeCheckBlock}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Verificar atualização do Media Box na Savano Store"
                disabled={checkingAppUpdate}
                onPress={onCheckAppUpdate}
                style={({ pressed }) => [
                  styles.smallActionBtn,
                  checkingAppUpdate && styles.btnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="cloud-download-outline"
                  size={16}
                  color={colors.primaryOnTint}
                />
                <Text style={styles.smallActionText}>
                  {checkingAppUpdate
                    ? "Verificando Savano Store..."
                    : "Verificar atualização do app"}
                </Text>
              </Pressable>
              {appUpdateMessage ? (
                <Text style={styles.eventMeta}>{appUpdateMessage}</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Alternar diagnóstico avançado"
            accessibilityState={{ expanded: advancedOpen }}
            onPress={() => setAdvancedOpen((prev) => !prev)}
            style={({ pressed }) => [
              styles.collapseHeader,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Diagnóstico avançado</Text>
              <Text style={styles.collapseSubtitle}>
                Métricas da sessão, logs sanitizados e envio remoto
              </Text>
            </View>
            <Ionicons
              name={advancedOpen ? "chevron-up" : "chevron-down"}
              size={20}
              color={colors.muted}
            />
          </Pressable>

          {advancedOpen ? (
            <View style={styles.advancedBody}>
              <View style={styles.metricsRow}>
                <View style={styles.metricCard}>
                  <Text style={styles.metricLabel}>Ações</Text>
                  <Text
                    style={[
                      styles.metricValue,
                      tabularNums,
                      { color: colors.primaryOnTint },
                    ]}
                  >
                    {summary.experiencesCount}
                  </Text>
                  <Text style={styles.metricHint}>Operações e conclusões</Text>
                </View>

                <View style={styles.metricCard}>
                  <Text style={styles.metricLabel}>Falhas</Text>
                  <Text
                    style={[
                      styles.metricValue,
                      tabularNums,
                      { color: colors.dangerText },
                    ]}
                  >
                    {summary.errorsCount}
                  </Text>
                  <Text style={styles.metricHint}>Ocorrências técnicas</Text>
                </View>
              </View>

              <View style={styles.subSection}>
                <View style={styles.eventsHeader}>
                  <Text style={styles.subSectionTitle}>Eventos recentes</Text>
                  <View style={styles.eventsActions}>
                    {onCopyDiagnostics ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Copiar diagnóstico sanitizado"
                        onPress={onCopyDiagnostics}
                        style={({ pressed }) => [
                          styles.smallActionBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="copy-outline"
                          size={14}
                          color={colors.text}
                        />
                        <Text style={styles.smallActionText}>Copiar</Text>
                      </Pressable>
                    ) : null}
                    {onClearLogs && events.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Limpar eventos locais"
                        onPress={onClearLogs}
                        style={({ pressed }) => [
                          styles.smallActionBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={14}
                          color={colors.dangerText}
                        />
                        <Text
                          style={[
                            styles.smallActionText,
                            { color: colors.dangerText },
                          ]}
                        >
                          Limpar
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
                {events.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Nenhum evento registrado nesta sessão.
                  </Text>
                ) : (
                  events.slice(0, 10).map((ev) => (
                    <View key={ev.id} style={styles.eventRow}>
                      <Text style={styles.eventMessage} numberOfLines={2}>
                        {ev.message}
                      </Text>
                      <Text style={[styles.eventMeta, tabularNums]}>
                        {ev.category === "technical" ? "Técnico" : "Uso"} •{" "}
                        {formatLocalTimestamp(ev.timestamp)}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              {onToggleTelemetry ? (
                <View style={styles.subSection}>
                  <View style={styles.eventsHeader}>
                    <View style={styles.flex}>
                      <Text style={styles.subSectionTitle}>
                        Diagnóstico remoto (opcional)
                      </Text>
                      <Text style={styles.emptyText}>
                        Envia logs sanitizados para seu PC de debug sem incluir
                        links ou dados pessoais.
                      </Text>
                    </View>
                    <Switch
                      value={telemetryEnabled}
                      onValueChange={onToggleTelemetry}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor={colors.text}
                    />
                  </View>

                  {telemetryEnabled ? (
                    <>
                      <TextInput
                        style={[
                          styles.endpointInput,
                          endpointFocused && styles.endpointInputFocused,
                        ]}
                        placeholder="https://seu-tunel.trycloudflare.com/telemetry"
                        placeholderTextColor={colors.muted}
                        value={telemetryEndpoint}
                        onChangeText={onChangeTelemetryEndpoint}
                        onFocus={() => setEndpointFocused(true)}
                        onBlur={() => setEndpointFocused(false)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                      />
                      <View style={styles.eventsHeader}>
                        <Text style={[styles.eventMeta, tabularNums]}>
                          Fila offline: {telemetryPendingCount} pendente(s)
                        </Text>
                        {onSyncTelemetry ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Sincronizar fila de telemetria"
                            disabled={syncingTelemetry}
                            onPress={onSyncTelemetry}
                            style={({ pressed }) => [
                              styles.smallActionBtn,
                              syncingTelemetry && styles.btnDisabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="cloud-upload-outline"
                              size={14}
                              color={colors.primaryOnTint}
                            />
                            <Text style={styles.smallActionText}>
                              {syncingTelemetry ? "Enviando..." : "Sincronizar"}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      {telemetryStatusMessage ? (
                        <Text style={styles.eventMeta}>
                          {telemetryStatusMessage}
                        </Text>
                      ) : null}
                    </>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  header: {
    gap: 4,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 26,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: radii.cardPadding,
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.bodyBold,
    fontSize: 16,
  },
  subSection: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  subSectionTitle: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  serviceLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  serviceName: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
  },
  stateBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    borderWidth: 1,
    backgroundColor: colors.inputBg,
  },
  stateText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
  },
  collapseHeader: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  collapseSubtitle: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: 2,
  },
  advancedBody: {
    gap: spacing.md,
  },
  metricsRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.inputBg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  metricLabel: {
    color: colors.muted,
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
  },
  metricValue: {
    fontFamily: fonts.display,
    fontSize: 28,
  },
  metricHint: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 11,
  },
  extractorHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  versionText: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 12,
    marginTop: 2,
  },
  primaryBtn: {
    minHeight: 44,
    backgroundColor: colors.primary,
    borderRadius: radii.inner,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryBtnText: {
    color: colors.primaryText,
    fontFamily: fonts.bodyBold,
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  errorBox: {
    backgroundColor: colors.dangerBg,
    borderRadius: radii.inner,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  successBox: {
    backgroundColor: colors.successBg,
    borderRadius: radii.inner,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: {
    color: colors.successText,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  emptyText: {
    color: colors.muted,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  eventRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 2,
  },
  eventMessage: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 13,
  },
  eventMeta: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 11,
  },
  eventsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  eventsActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  smallActionBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.inputBg,
  },
  smallActionText: {
    color: colors.text,
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
  },
  endpointInput: {
    minHeight: 44,
    backgroundColor: colors.inputBg,
    borderRadius: radii.inner,
    borderWidth: 1,
    borderColor: colors.borderInput,
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  endpointInputFocused: {
    borderColor: colors.borderFocus,
  },
  storeCheckBlock: {
    gap: 6,
    alignItems: "flex-start",
  },
});
