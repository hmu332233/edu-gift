import { defineConfig } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .env.example. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
	worker: {
		name: "gift-for-team",
		compatibilityDate: "2025-12-01",
		assets: {
			notFoundHandling: "single-page-application",
		},
	},
});
