// Scroll reveals: elements with [data-reveal] fade/slide in once visible.
// Siblings inside a [data-reveal-group] get a staggered delay.
// CSS lives in styles/global.css; without JS nothing is hidden.

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

for (const group of document.querySelectorAll<HTMLElement>(
  "[data-reveal-group]",
)) {
  group
    .querySelectorAll<HTMLElement>(":scope > [data-reveal]")
    .forEach((el, i) => {
      el.style.setProperty("--reveal-i", String(i));
    });
}

const targets = document.querySelectorAll<HTMLElement>("[data-reveal]");

if (reduced || !("IntersectionObserver" in window)) {
  for (const el of targets) el.classList.add("is-in");
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -10% 0px", threshold: 0.12 },
  );
  for (const el of targets) io.observe(el);
}

// Header: glassy once the page scrolls.
const header = document.querySelector<HTMLElement>("[data-header]");
if (header) {
  const onScroll = () =>
    header.toggleAttribute("data-scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}
