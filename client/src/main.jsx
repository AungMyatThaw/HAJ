import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import "@mantine/core/styles.css";
import "./App.css";
import App from "./App";

const theme = createTheme({
  colors: {
    green: [
      "#f0fdf4",
      "#dcfce7",
      "#bbf7d0",
      "#86efac",
      "#4ade80",
      "#16a34a", // index 5 (primary)
      "#15803d",
      "#166534",
      "#14532d",
      "#0f2f1d",
    ],
    blue: [
      "#eff6ff",
      "#dbeafe",
      "#bfdbfe",
      "#93c5fd",
      "#60a5fa",
      "#2563eb", // index 5 (secondary)
      "#1d4ed8",
      "#1e40af",
      "#1e3a8a",
      "#172554",
    ],
  },
  primaryColor: "green",
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <MantineProvider theme={theme}>
      <App />
    </MantineProvider>
  </StrictMode>,
);
