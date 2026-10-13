import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import "@mantine/core/styles.css";

// Import the App component and the CSS file
import "./App.css"; 
import App from "./App";

const theme = createTheme({
  primaryColor: "green",
  fontFamily:
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  headings: {
    fontFamily:
      "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontWeight: "700",
  },
  defaultRadius: "md",
  components: {
    TextInput: {
      styles: {
        input: {
          "&[data-error]": {
            borderColor: "var(--mantine-color-gray-4) !important",
            color: "var(--mantine-color-dark-9) !important",
          },
          "&[data-error]::placeholder": {
            color: "var(--mantine-color-gray-5) !important",
          },
        },
      },
    },
    Checkbox: {
      styles: {
        input: {
          "&[data-error]": {
            borderColor: "var(--mantine-color-gray-4) !important",
          },
        },
      },
    },
    FileInput: {
      styles: {
        input: {
          "&[data-error]": {
            borderColor: "var(--mantine-color-gray-4) !important",
            color: "var(--mantine-color-dark-9) !important",
          },
          "&[data-error]::placeholder": {
            color: "var(--mantine-color-gray-5) !important",
          },
        },
      },
    },
    Modal: {
      styles: {
        close: {
          color: "#c92a2a",
          "&:hover": {
            backgroundColor: "#ffc9c9",
            color: "#c92a2a",
          },
        },
      },
    },
  },
});
//Separate creation of Root element and rendering
const rootElement = document.getElementById("root");

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <MantineProvider theme={theme}>
        <App />
      </MantineProvider>
    </StrictMode>
  );
}