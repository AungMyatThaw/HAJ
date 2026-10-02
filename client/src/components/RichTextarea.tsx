import React, { useEffect, useRef, useState } from "react";
import { Text, Box } from "@mantine/core";
import { IconList } from "@tabler/icons-react";
import "./RichTextarea.css";

export interface RichTextareaProps {
  id?: string;
  label?: React.ReactNode;
  required?: boolean;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  error?: React.ReactNode;
  minRows?: number;
  style?: React.CSSProperties;
}

function isContentEmpty(html: string): boolean {
  if (!html) return true;
  const stripped = html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  return stripped.length === 0;
}

export const RichTextarea: React.FC<RichTextareaProps> = ({
  id,
  label,
  required,
  placeholder,
  value,
  onChange,
  error,
  minRows = 3,
  style,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [activeStates, setActiveStates] = useState({
    bold: false,
    italic: false,
    underline: false,
    list: false,
  });

  const minHeight = Math.max(90, minRows * 28);

  const updateActiveStates = () => {
    try {
      setActiveStates({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        list: document.queryCommandState("insertUnorderedList"),
      });
    } catch {
      // Ignore if document selection is unavailable
    }
  };

  const applyCommand = (command: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false);
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      const empty = isContentEmpty(html);
      onChange(empty ? "" : html);
    }
    updateActiveStates();
  };

  const handleInput = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const empty = isContentEmpty(html);
    onChange(empty ? "" : html);
    updateActiveStates();
  };

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== (value || "")) {
      if (document.activeElement !== editorRef.current) {
        editorRef.current.innerHTML = value || "";
      }
    }
  }, [value]);

  const isEmpty = isContentEmpty(value);

  return (
    <Box id={id} className="rich-textarea-wrapper" style={style}>
      {label && (
        <Text size="sm" fw={500} style={{ color: "#212529" }}>
          {label}
          {required && (
            <span style={{ color: "#fa5252", marginLeft: 4 }}>*</span>
          )}
        </Text>
      )}

      <div
        className={`rich-textarea-container ${error ? "has-error" : ""}`}
        style={{ minHeight: minHeight + 46 }}
      >
        <div
          className="rich-textarea-editor-wrap"
          onClick={() => editorRef.current?.focus()}
        >
          {isEmpty && placeholder && (
            <div className="rich-textarea-placeholder">{placeholder}</div>
          )}
          <div
            ref={editorRef}
            className="rich-textarea-editor"
            contentEditable
            suppressContentEditableWarning
            style={{ minHeight }}
            onInput={handleInput}
            onKeyUp={updateActiveStates}
            onMouseUp={updateActiveStates}
            onFocus={updateActiveStates}
          />
        </div>

        <div className="rich-textarea-toolbar">
          <div className="rich-toolbar-buttons">
            <button
              type="button"
              className={`rich-toolbar-btn rich-toolbar-btn-bold ${
                activeStates.bold ? "active" : ""
              }`}
              title="Bold (Ctrl+B)"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCommand("bold");
              }}
            >
              B
            </button>

            <button
              type="button"
              className={`rich-toolbar-btn rich-toolbar-btn-italic ${
                activeStates.italic ? "active" : ""
              }`}
              title="Italic (Ctrl+I)"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCommand("italic");
              }}
            >
              I
            </button>

            <button
              type="button"
              className={`rich-toolbar-btn rich-toolbar-btn-underline ${
                activeStates.underline ? "active" : ""
              }`}
              title="Underline (Ctrl+U)"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCommand("underline");
              }}
            >
              U
            </button>

            <button
              type="button"
              className={`rich-toolbar-btn ${activeStates.list ? "active" : ""}`}
              title="Bullet list"
              onMouseDown={(e) => {
                e.preventDefault();
                applyCommand("insertUnorderedList");
              }}
            >
              <IconList size={16} stroke={1.8} />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <Text size="xs" c="red" mt={2}>
          {error}
        </Text>
      )}
    </Box>
  );
};

export default RichTextarea;
