import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          main: "#090B12",
          elevated: "#0E121D",
          card: "#141824",
          cardHover: "#191E2E",
        },
        border: {
          subtle: "#252A38",
          active: "#3B4258",
        },
        accent: {
          primary: "#818CF8",
          secondary: "#A78BFA",
          attendance: "#34D399",
          danger: "#F87171",
          warning: "#FBBF24",
        },
        text: {
          primary: "#F1F5F9",
          secondary: "#94A3B8",
          muted: "#64748B",
        },
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #818CF8 0%, #A78BFA 100%)",
        "brand-gradient-soft":
          "linear-gradient(135deg, rgba(129, 140, 248, 0.16) 0%, rgba(167, 139, 250, 0.14) 100%)",
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "SF Mono",
          "ui-monospace",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      boxShadow: {
        glass: "0 12px 40px -12px rgba(0, 0, 0, 0.65)",
        "accent-glow": "0 8px 28px -6px rgba(129, 140, 248, 0.35)",
        "emerald-glow": "0 0 16px -4px rgba(52, 211, 153, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
