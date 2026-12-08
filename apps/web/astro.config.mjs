import starlight from "@astrojs/starlight";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// No Astro `i18n` block on purpose: Starlight would inherit it and make the
// docs Arabic-first. The marketing pages route ar (/) and en (/en/) by hand.
//
// Starlight still generates an Astro i18n config from its own default locale.
// With the built-in default ("en"), Astro's i18n middleware answers 404 for
// any /en/... path (a "prefixed default locale"), which breaks /en/. Tagging
// the docs root locale as `en-US` keeps the docs English at /docs/ and frees
// the /en/ prefix for the marketing site.
export default defineConfig({
  site: "https://tahseel.example",
  vite: { plugins: [tailwindcss()] },
  integrations: [
    starlight({
      title: "Tahseel Docs",
      locales: { root: { label: "English", lang: "en-US" } },
      logo: {
        src: "./src/assets/brand/mark-color.svg",
        alt: "Tahseel",
      },
      favicon: "/favicon.svg",
      customCss: ["@fontsource-variable/inter", "./src/styles/starlight.css"],
      sidebar: [{ label: "Getting started", slug: "docs" }],
    }),
  ],
});
