/**
 * Interactive Case Study Module
 * - Architecture component tablist with arrow-key & click selection
 * - Sticky table-of-contents active section tracking
 * - Subtle reading-progress bar with reduced-motion fidelity
 */

function initArchitectureExplorer(root) {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = Array.from(root.querySelectorAll('[role="tabpanel"]'));
  if (!tabs.length || !panels.length) return;

  const activateTab = (targetTab, { moveFocus = false } = {}) => {
    const targetPanelId = targetTab.getAttribute("aria-controls");

    tabs.forEach((tab) => {
      const isSelected = tab === targetTab;
      tab.setAttribute("aria-selected", String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
    });

    panels.forEach((panel) => {
      panel.hidden = panel.id !== targetPanelId;
    });

    if (moveFocus) {
      targetTab.focus();
    }
  };

  // Initialize cleanly so non-JS environments still see stacked panels if needed
  const initiallySelected =
    tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0];
  activateTab(initiallySelected);

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));

    tab.addEventListener("keydown", (event) => {
      let nextIndex = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = tabs.length - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        activateTab(tabs[nextIndex], { moveFocus: true });
      }
    });
  });
}

function initCaseStudyToc() {
  const tocLinks = Array.from(document.querySelectorAll("[data-toc-link]"));
  if (!tocLinks.length || !("IntersectionObserver" in window)) return;

  const sections = tocLinks
    .map((link) => {
      const id = link.getAttribute("href")?.replace("#", "");
      return id ? document.getElementById(id) : null;
    })
    .filter(Boolean);

  if (!sections.length) return;

  const setActive = (id) => {
    tocLinks.forEach((link) => {
      if (link.getAttribute("href") === `#${id}`) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  setActive(sections[0].id);

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

      if (visible.length > 0) {
        setActive(visible[0].target.id);
      }
    },
    {
      rootMargin: "-18% 0px -65% 0px",
      threshold: 0.05,
    }
  );

  sections.forEach((sec) => observer.observe(sec));
}

function initReadingProgress() {
  const bar = document.querySelector("[data-reading-progress]");
  const article = document.querySelector("[data-case-article]");
  if (!bar || !article) return;

  let rafPending = false;

  const update = () => {
    rafPending = false;
    const rect = article.getBoundingClientRect();
    const totalScrollable = Math.max(1, article.offsetHeight - window.innerHeight * 0.55);
    const progressed = Math.min(1, Math.max(0, -rect.top / totalScrollable));
    bar.style.setProperty("--read-progress", progressed.toFixed(4));
  };

  update();
  window.addEventListener(
    "scroll",
    () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
}

function initCaseStudyPage() {
  document.querySelectorAll("[data-arch-explorer]").forEach(initArchitectureExplorer);
  initCaseStudyToc();
  initReadingProgress();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCaseStudyPage, { once: true });
} else {
  initCaseStudyPage();
}
