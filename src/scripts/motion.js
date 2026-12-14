/**
 * Calm Scroll Reveals & Motion Accessibility
 * Respects `prefers-reduced-motion: reduce` and keeps all content accessible without JS.
 */

export function initMotion() {
  const revealNodes = Array.from(document.querySelectorAll("[data-reveal]"));
  if (!revealNodes.length) {
    return;
  }

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const revealImmediately = () => {
    revealNodes.forEach((node) => {
      node.setAttribute("data-reveal", "visible");
    });
  };

  if (reducedMotionQuery.matches || !("IntersectionObserver" in window)) {
    revealImmediately();
    return;
  }

  let batchIndex = 0;
  let resetTimer = null;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        // Subtle stagger for elements entering the viewport together
        const delay = Math.min(batchIndex * 65, 260);
        entry.target.style.setProperty("--reveal-delay", `${delay}ms`);
        entry.target.setAttribute("data-reveal", "visible");
        observer.unobserve(entry.target);

        batchIndex += 1;
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          batchIndex = 0;
        }, 120);
      });
    },
    {
      rootMargin: "0px 0px -8% 0px",
      threshold: 0.08,
    }
  );

  revealNodes.forEach((node) => observer.observe(node));

  reducedMotionQuery.addEventListener("change", (event) => {
    if (event.matches) {
      observer.disconnect();
      revealImmediately();
    }
  });
}
