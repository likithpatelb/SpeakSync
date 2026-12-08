import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Noto Sans Devanagari", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        brand: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          400: "#818CF8",
          500: "#6366F1",
          600: "#4F46E5",
          700: "#4338CA",
        },
        aurora: {
          base: "var(--aurora-bg)",
          surface: "var(--aurora-surface)",
          border: "var(--aurora-border)",
          violet: "#8B5CF6",
          cyan: "#22D3EE",
          emerald: "#34D399",
          amber: "#F59E0B",
          rose: "#F43F5E",
        },
      },
      keyframes: {
        "fade-slide-in": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "aurora-drift": {
          "0%, 100%": { transform: "translate(0px, 0px) scale(1)" },
          "50%": { transform: "translate(-14px, 10px) scale(1.06)" },
        },
      },
      animation: {
        "fade-slide-in": "fade-slide-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "aurora-drift": "aurora-drift 12s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
