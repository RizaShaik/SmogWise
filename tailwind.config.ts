import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        aqi: {
          good: "#15803d",
          moderate: "#a16207",
          sensitive: "#c2410c",
          unhealthy: "#b91c1c",
          veryUnhealthy: "#7e22ce",
          hazardous: "#881337",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
