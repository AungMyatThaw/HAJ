import React, { useRef } from "react";
import { Box, TextInput, ActionIcon } from "@mantine/core";
import { IconCalendar, IconX } from "@tabler/icons-react";

interface DateFilterInputProps {
  placeholder?: string;
  value: string; // "YYYY-MM-DD" or ""
  onChange: (val: string) => void;
  min?: string;
  max?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  radius?: "xs" | "sm" | "md" | "lg" | "xl";
  minWidth?: number | string;
  ariaLabel?: string;
  className?: string;
}

export default function DateFilterInput({
  placeholder = "YY/MM/DD",
  value,
  onChange,
  min,
  max,
  size = "sm",
  radius = "md",
  minWidth = 140,
  ariaLabel,
  className,
}: DateFilterInputProps) {
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);

  const formattedDisplay = value ? value.replace(/-/g, "/") : "";

  const handleOpenPicker = () => {
    if (hiddenInputRef.current) {
      try {
        if (typeof hiddenInputRef.current.showPicker === "function") {
          hiddenInputRef.current.showPicker();
        } else {
          hiddenInputRef.current.focus();
          hiddenInputRef.current.click();
        }
      } catch {
        hiddenInputRef.current.click();
      }
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
  };

  return (
    <Box className={className} style={{ position: "relative", display: "inline-block" }}>
      {/* Hidden native date input to drive the picker */}
      <input
        ref={hiddenInputRef}
        type="date"
        value={value || ""}
        min={min}
        max={max}
        onChange={(e) => {
          const val = e.target.value;
          if (min && val && val < min) return; // reject dates before min
          if (max && val && val > max) return; // reject dates after max
          onChange(val);
        }}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: 0,
          height: 0,
          opacity: 0,
          border: "none",
          padding: 0,
          margin: 0,
          pointerEvents: "none",
        }}
      />

      <TextInput
        readOnly
        value={formattedDisplay}
        placeholder={placeholder}
        onClick={handleOpenPicker}
        size={size}
        radius={radius}
        aria-label={ariaLabel || placeholder}
        leftSection={<IconCalendar size={14} color="#94A3B8" />}
        rightSection={
          value ? (
            <ActionIcon
              size="xs"
              color="gray"
              variant="subtle"
              onClick={handleClear}
              aria-label="Clear date"
            >
              <IconX size={12} />
            </ActionIcon>
          ) : null
        }
        styles={{
          input: {
            cursor: "pointer",
            borderColor: "#CBD5E1",
            minWidth: minWidth,
            backgroundColor: "#FFFFFF",
            color: value ? "#1E293B" : undefined,
            userSelect: "none",
          },
        }}
      />
    </Box>
  );
}
