// Public contact details. PLACEHOLDERS: replace before launch.
export const site = {
  url: "https://tahseel.example",
  email: "email@example.com",
  phone: "+249 000 000 000",
  whatsapp: "+249 000 000 000",
  hq: {
    ar: "بورتسودان، السودان",
    en: "Port Sudan, Sudan",
  },
} as const;

/** Strip everything but digits and a leading + for tel:/wa.me links. */
export const telHref = (phone: string): string =>
  `tel:${phone.replace(/[^\d+]/g, "")}`;
export const waHref = (phone: string): string =>
  `https://wa.me/${phone.replace(/\D/g, "")}`;
