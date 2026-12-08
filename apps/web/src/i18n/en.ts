import type { Dict } from "./ar";

export const en: Dict = {
  meta: {
    title: "Tahseel | The payment gateway for Sudan",
    description:
      "Tahseel is a Sudanese payment gateway. Request payment by API, hosted checkout or payment link, let customers pay on local rails, and get every payment confirmed at the source.",
  },
  nav: {
    solutions: "Solutions",
    developers: "Developers",
    pricing: "Pricing",
    contact: "Contact",
    docs: "Docs",
    cta: "Get early access",
    menu: "Menu",
    otherLang: "العربية",
    otherLangLabel: "عرض النسخة العربية",
    home: "Tahseel home",
  },
  hero: {
    badge: "Coming soon to Sudan · Early access",
    titleA: "Payments confirmed",
    titleHighlight: "at the source.",
    titleB: "No more screenshots.",
    subtitle:
      "Tahseel connects your store or platform to local payment rails. Create a payment request, your customer pays the way they already do, and you get a confirmation the moment the bank or wallet confirms it, with an instant webhook to your system.",
    ctaPrimary: "Get early access",
    ctaSecondary: "Read the docs",
    toast: "Confirmed · webhook sent",
    payer: "Payer",
    merchant: "Merchant",
    note: "Demo figures are illustrative.",
  },
  how: {
    eyebrow: "How it works",
    title: "Three steps from request to confirmed",
    subtitle:
      "No manual transfers, no matching screenshots. Every payment has a unique ID and a clear status you can verify through the API.",
    steps: [
      {
        title: "Create a payment request",
        body: "Through the API, the hosted checkout, or a payment link you share on WhatsApp.",
      },
      {
        title: "Your customer pays locally",
        body: "From their bank app, wallet or a payment outlet, the way they pay every day.",
      },
      {
        title: "Confirmed at the source",
        body: "A payment only counts once the rail confirms it. Then a signed webhook reaches you instantly.",
      },
    ],
  },
  integrations: {
    eyebrow: "Integrations",
    title: "One connection to every local rail",
    subtitle:
      "Integrate with Tahseel once. We handle the banks, wallets and payment outlets, and everything added later.",
    comingSoon: "Coming soon",
    hub: "Tahseel",
    useCases: ["Online store", "Payment links", "Fees & bills", "Marketplaces"],
    note: "Each integration launches only after Central Bank of Sudan approval.",
  },
  solutions: {
    eyebrow: "Solutions",
    title: "Built for the way Sudan sells",
    subtitle:
      "Whether you run an online store, a school, or sell on social media, Tahseel fits.",
    comingSoon: "Coming soon",
    ecommerce: {
      title: "Online stores",
      body: "A hosted checkout and a clean API for your store or app, with instant confirmation on every order.",
      orderLabel: "Order #1042",
      pending: "Awaiting payment",
      paid: "Paid",
    },
    links: {
      title: "Payment links & invoices",
      body: "No website needed: create a link or QR code and send it to your customer on WhatsApp or Facebook.",
      share: "Share link",
    },
    bills: {
      title: "Fees, bills & subscriptions",
      body: "Schools, universities and service providers: collect recurring fees and see who has paid and who hasn't.",
      due: "Due",
      paid: "Paid",
    },
    marketplaces: {
      title: "Marketplaces & platforms",
      body: "Collect payments for every merchant on your platform, with separate accounts and reports per seller. Automatic payout splitting is coming soon.",
      sellers: "Sellers",
    },
  },
  developers: {
    eyebrow: "For developers",
    title: "An API you'll like from the first request",
    subtitle:
      "A familiar, Stripe-style REST API, a full test mode and signed webhooks. Start integrating today in the sandbox.",
    points: [
      {
        title: "Idempotency keys",
        body: "Every POST carries an Idempotency-Key, so a retry never creates a duplicate payment.",
      },
      {
        title: "Signed webhooks",
        body: "HMAC-SHA256 signature on every event, with automatic retries for about three days.",
      },
      {
        title: "Full test mode",
        body: "sk_test_ keys and a simulated rail to try success, decline and timeout flows.",
      },
    ],
    cta: "Start with the docs",
    createTab: "Create a payment",
    webhookTab: "Verify a webhook",
  },
  trust: {
    eyebrow: "Security & trust",
    title: "Confirmed, or it didn't happen",
    subtitle:
      "Tahseel is built on one rule: never trust what the payer sends. Confirmation comes from the payment rail alone.",
    items: [
      {
        title: "Rail-confirmed only",
        body: "No screenshots, no transaction IDs typed in by the payer.",
      },
      {
        title: "Double-entry ledger",
        body: "Every payment posts a balanced, append-only journal entry.",
      },
      {
        title: "Signed webhooks",
        body: "Verify that every event really came from us, untampered.",
      },
      {
        title: "Audit logs",
        body: "Every sensitive operation is logged and needs two-person approval.",
      },
      {
        title: "Your money goes to you",
        body: "Customers pay straight into your account. We never hold your funds.",
      },
      {
        title: "Designed around CBoS requirements",
        body: "Designed to align with Central Bank of Sudan requirements and ISO 20022.",
      },
    ],
  },
  pricing: {
    eyebrow: "Pricing",
    title: "Clear, per-transaction pricing",
    body: "Pay only when a payment succeeds, with no setup or monthly fees. Custom pricing for high volumes.",
    points: [
      "No setup fees",
      "No monthly fees",
      "Pay only on successful payments",
    ],
    cta: "Contact sales",
  },
  contact: {
    eyebrow: "Contact",
    title: "Let's talk",
    subtitle:
      "Register for early access or ask us anything. We usually reply within one business day.",
    email: "Email",
    phone: "Phone",
    whatsapp: "WhatsApp",
    hq: "Headquarters",
  },
  footer: {
    tagline: "A Sudanese payment gateway. Payments confirmed at the source.",
    product: "Product",
    company: "Company",
    privacy: "Privacy policy",
    terms: "Terms",
    rights: "All rights reserved.",
  },
};
