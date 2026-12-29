import { defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

import { loadEnv } from "vite";

const { VITE_SITE_URL } = loadEnv("production", process.cwd(), "VITE_SITE_URL");

export default defineConfig({
	worker: {
		name: "gift-for-team",
		compatibilityDate: "2025-12-01",
		...(VITE_SITE_URL && { domains: [new URL(VITE_SITE_URL).hostname] }),
		workersDev: false,
		previewUrls: false,
		assets: {
			notFoundHandling: "single-page-application",
		},
	},
});
