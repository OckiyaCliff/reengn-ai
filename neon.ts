import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  preview: {
    realtime: {
      allowedOrigins: [
        "https://reengn.online",
        "https://www.reengn.online",
        "http://localhost:3000",
      ],
    },
  },
  auth: true,
  functions: {
    hello: { name: "Hello World", source: "./hello.ts" },
    watchdog: {
      name: "Session Watchdog",
      source: "./watchdog.ts",
      env: {
        VIDU_API_KEY: {
          value: process.env.VIDU_API_KEY,
          required: false,
          onUndefined: "skip",
        },
        VIDU_API_BASE: {
          value: process.env.VIDU_API_BASE,
          required: false,
          onUndefined: "skip",
        },
        VIDU_COST_CENTS_PER_MIN: {
          value: process.env.VIDU_COST_CENTS_PER_MIN,
          required: false,
          onUndefined: "skip",
        },
        PRICE_MARKUP: {
          value: process.env.PRICE_MARKUP,
          required: false,
          onUndefined: "skip",
        },
        CREDIT_PRICE_CENTS: {
          value: process.env.CREDIT_PRICE_CENTS,
          required: false,
          onUndefined: "skip",
        },
      },
    },
  },
  buckets: {
    // "private" is the default; use "public_read" for anonymous reads
    uploads: { access: "private" },
  },
  triggers: {
    "session-watchdog": {
      type: "schedule",
      function: "watchdog",
      cron: "* * * * *",
      functionPath: "/cron",
      enabled: true,
    },
  },
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch: no overrides, uses project defaults
      return {};
    }
    if (!branch.exists) {
      // New non-default branches: auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
