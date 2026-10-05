import React, { useState, useRef, useCallback, useEffect } from "react";
import { Box, Text, ActionIcon } from "@mantine/core";
import { IconCheck, IconTrash, IconX } from "@tabler/icons-react";

export interface ToastNotification {
  type: "create" | "edit" | "delete" | "success";
  title: string;
  message?: string;
}

export function useNotificationToast() {
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [progress, setProgress] = useState(100);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const dismissToast = useCallback(() => {
    setToast(null);
    setProgress(100);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showToast = useCallback((notif: ToastNotification, duration = 5000) => {
    setToast(notif);
    setProgress(100);

    if (timerRef.current) clearInterval(timerRef.current);

    const TICK = 50;
    let elapsed = 0;

    timerRef.current = setInterval(() => {
      elapsed += TICK;
      const remaining = Math.max(0, 100 - (elapsed / duration) * 100);
      setProgress(remaining);

      if (elapsed >= duration) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setToast(null);
        setProgress(100);
      }
    }, TICK);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return { toast, progress, showToast, dismissToast };
}

interface NotificationToastProps {
  toast: ToastNotification | null;
  progress: number;
  onDismiss: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = ({
  toast,
  progress,
  onDismiss,
}) => {
  if (!toast) return null;

  const isDelete = toast.type === "delete";

  const config = isDelete
    ? {
        bg: "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)",
        border: "1.5px solid #FCA5A5",
        shadow: "0 8px 32px rgba(220,38,38,0.22), 0 2px 8px rgba(0,0,0,0.10)",
        iconBg: "linear-gradient(135deg, #DC2626, #EF4444)",
        iconShadow: "0 2px 8px rgba(220,38,38,0.35)",
        titleColor: "#991B1B",
        textColor: "#B91C1C",
        closeColor: "#B91C1C",
        trackBg: "#FECACA",
        barBg: "linear-gradient(90deg, #DC2626, #EF4444)",
      }
    : {
        bg: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)",
        border: "1.5px solid #6EE7B7",
        shadow: "0 8px 32px rgba(22,163,74,0.18), 0 2px 8px rgba(0,0,0,0.10)",
        iconBg: "linear-gradient(135deg, #16A34A, #22C55E)",
        iconShadow: "0 2px 8px rgba(22,163,74,0.3)",
        titleColor: "#065F46",
        textColor: "#047857",
        closeColor: "#047857",
        trackBg: "#A7F3D0",
        barBg: "linear-gradient(90deg, #16A34A, #22C55E)",
      };

  return (
    <Box
      style={{
        position: "fixed",
        top: 24,
        right: 24,
        zIndex: 9999,
        width: 360,
        borderRadius: 12,
        overflow: "hidden",
        boxShadow: config.shadow,
        background: config.bg,
        border: config.border,
      }}
    >
      <Box style={{ padding: "16px 16px 12px 16px" }}>
        <Box style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          {/* Circular Icon */}
          <Box
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              background: config.iconBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: config.iconShadow,
            }}
          >
            {isDelete ? (
              <IconTrash size={18} color="#FFFFFF" stroke={2.5} />
            ) : (
              <IconCheck size={20} color="#FFFFFF" stroke={3} />
            )}
          </Box>

          {/* Text Container */}
          <Box style={{ flex: 1, minWidth: 0 }}>
            <Text fw={700} size="sm" c={config.titleColor} style={{ lineHeight: 1.3 }}>
              {toast.title}
            </Text>
            {toast.message && (
              <Text size="xs" c={config.textColor} mt={3} style={{ lineHeight: 1.4, wordBreak: "break-word" }}>
                {toast.message}
              </Text>
            )}
          </Box>

          {/* Dismiss button */}
          <ActionIcon
            variant="subtle"
            size="sm"
            radius="xl"
            onClick={onDismiss}
            style={{ color: config.closeColor, flexShrink: 0 }}
            title="Dismiss"
          >
            <IconX size={15} stroke={2.5} />
          </ActionIcon>
        </Box>
      </Box>

      {/* Running Progress Bar */}
      <Box style={{ height: 4, background: config.trackBg }}>
        <Box
          style={{
            height: "100%",
            width: `${progress}%`,
            background: config.barBg,
            transition: "width 50ms linear",
            borderRadius: "0 2px 2px 0",
          }}
        />
      </Box>
    </Box>
  );
};
