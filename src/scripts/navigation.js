/**
 * Accessible Navigation, Mobile Drawer & Active Section Tracking
 */

const DESKTOP_BREAKPOINT = "(min-width: 56rem)";

export function initNavigation() {
  const header = document.querySelector("[data-site-header]");
  const toggleBtn = document.querySelector("[data-nav-toggle]");
  const drawer = document.querySelector("[data-mobile-drawer]");
  const drawerLinks = Array.from(document.querySelectorAll("[data-drawer-link]"));
  const navLinks = Array.from(document.querySelectorAll("[data-nav-link]"));
  const mainEl = document.querySelector("[data-page-main]");
  const footerEl = document.querySelector(".site-footer");

  initHeaderScrollState(header);
  initActiveSectionObserver(navLinks);

  if (!toggleBtn || !drawer) {
    return;
  }

  let isOpen = false;
  let hideTimer = null;

  const setBackgroundInert = (inertState) => {
    [mainEl, footerEl].forEach((el) => {
      if (!el) return;
      if ("inert" in el) {
        el.inert = inertState;
      } else if (inertState) {
        el.setAttribute("aria-hidden", "true");
      } else {
        el.removeAttribute("aria-hidden");
      }
    });
  };

  const setDrawerState = (open, { restoreFocus = false } = {}) => {
    if (open === isOpen) return;
    isOpen = open;
    window.clearTimeout(hideTimer);

    toggleBtn.setAttribute("aria-expanded", String(open));
    toggleBtn.setAttribute(
      "aria-label",
      open ? "Close navigation menu" : "Open navigation menu"
    );

    const labelEl = toggleBtn.querySelector("span");
    if (labelEl) {
      labelEl.textContent = open ? "Close" : "Menu";
    }

    setBackgroundInert(open);

    if (open) {
      drawer.hidden = false;
      document.body.style.overflow = "hidden";
      requestAnimationFrame(() => {
        drawer.classList.add("is-open");
        drawerLinks[0]?.focus({ preventScroll: true });
      });
    } else {
      drawer.classList.remove("is-open");
      document.body.style.overflow = "";
      hideTimer = window.setTimeout(() => {
        if (!isOpen) {
          drawer.hidden = true;
        }
      }, 380);

      if (restoreFocus) {
        toggleBtn.focus();
      }
    }
  };

  toggleBtn.addEventListener("click", () => {
    setDrawerState(!isOpen);
  });

  drawerLinks.forEach((link) => {
    link.addEventListener("click", () => setDrawerState(false));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen) {
      setDrawerState(false, { restoreFocus: true });
    }
  });

  // Automatically close drawer if viewport widens to desktop layout
  const desktopMedia = window.matchMedia(DESKTOP_BREAKPOINT);
  desktopMedia.addEventListener("change", (event) => {
    if (event.matches && isOpen) {
      setDrawerState(false);
    }
  });
}

function initHeaderScrollState(header) {
  if (!header) return;

  const updateScroll = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  };

  updateScroll();
  window.addEventListener("scroll", updateScroll, { passive: true });
}

function initActiveSectionObserver(navLinks) {
  if (!navLinks.length || !("IntersectionObserver" in window)) {
    return;
  }

  const linkMap = new Map();
  navLinks.forEach((link) => {
    const targetId = link.getAttribute("href")?.replace("#", "");
    if (targetId) {
      linkMap.set(targetId, link);
    }
  });

  const sections = Array.from(linkMap.keys())
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (!sections.length) return;

  const setActiveLink = (activeId) => {
    navLinks.forEach((link) => {
      const id = link.getAttribute("href")?.replace("#", "");
      if (id === activeId) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (visible.length > 0) {
        setActiveLink(visible[0].target.id);
      }
    },
    {
      rootMargin: "-30% 0px -55% 0px",
      threshold: [0.1, 0.35],
    }
  );

  sections.forEach((section) => observer.observe(section));
}
