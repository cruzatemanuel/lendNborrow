import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "lendnborrow",
    entrypoint: "./worker/src/index.ts",
    compatibilityDate: "2026-12-30",
    compatibilityFlags: ["nodejs_compat"],
    placement: {
      region: "aws:ap-southeast-1",
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.01,
      },
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ALLOWED_EMAIL_DOMAIN: bindings.text("@g.batstate-u.edu.ph"),
      SUPABASE_STORAGE_BUCKET: bindings.text("item-images"),
      GOOGLE_AUTH_ENABLED: bindings.text("false"),
    },
  },
});
