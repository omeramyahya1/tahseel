// Payment rails shown on the site. Integrations are NOT live: every mention
// must say "coming soon" until CBoS approval and a signed agreement.
// Official logos: drop `<id>.svg|png|webp` into src/assets/partners/
// (with written permission from the brand); until then a name chip shows.

export const partners = [
  { id: "bankak", name: { ar: "بنكك", en: "Bankak" } },
  { id: "fawry", name: { ar: "فوري", en: "Fawry" } },
  { id: "cashi", name: { ar: "كاشي", en: "Cashi" } },
] as const;

const logos = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/partners/*.{svg,png,webp}",
  { eager: true },
);

export function partnerLogo(id: string): ImageMetadata | undefined {
  const hit = Object.entries(logos).find(([path]) =>
    path.split("/").pop()?.startsWith(`${id}.`),
  );
  return hit?.[1].default;
}
