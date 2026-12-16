/**
 * Accessible Navigation, Mobile Drawer & Active Section Tracking
 */

const DESKTOP_BREAKPOINT = "(min-width: 56rem)";

export function initNavigation() {
  const header = document.querySelector("[data-site-header]");
  const brandLink = header?.querySelector(".brand-mark");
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
    [mainEl, footerEl, brandLink].forEach((el) => {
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
    if (!isOpen) return;

    if (event.key === "Escape") {
      setDrawerState(false, { restoreFocus: true });
      return;
    }

    if (event.key === "Tab" && drawerLinks.length > 0) {
      const firstDrawerLink = drawerLinks[0];
      const lastDrawerLink = drawerLinks[drawerLinks.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === toggleBtn) {
          event.preventDefault();
          lastDrawerLink.focus();
        } else if (active === firstDrawerLink) {
          event.preventDefault();
          toggleBtn.focus();
        }
      } else {
        if (active === toggleBtn) {
          event.preventDefault();
          firstDrawerLink.focus();
        } else if (active === lastDrawerLink) {
          event.preventDefault();
          toggleBtn.focus();
        }
      }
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
  if (!navLinks.length) {
    return;
  }

  // Only observe same-page anchor links so subpage links keep their active state
  const samePageLinks = navLinks.filter((link) => {
    const href = link.getAttribute("href") || "";
    return href.startsWith("#");
  });

  if (!samePageLinks.length) {
    return;
  }

  const sections = samePageLinks
    .map((link) => {
      const id = link.getAttribute("href").slice(1);
      const el = id ? document.getElementById(id) : null;
      return el ? { id, el } : null;
    })
    .filter(Boolean);

  if (!sections.length) return;

  const setActiveLink = (activeId) => {
    samePageLinks.forEach((link) => {
      const id = link.getAttribute("href").slice(1);
      if (activeId && id === activeId) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  let rafPending = false;

  // Compute active section by top crossing rather than intersectionRatio so tall sections
  // (e.g. Selected Projects) stay highlighted reliably on desktop and mobile.
  const updateActiveSection = () => {
    rafPending = false;
    const triggerY = Math.min(260, window.innerHeight * 0.32);
    let activeId = null;

    for (const { id, el } of sections) {
      const rect = el.getBoundingClientRect();
      if (rect.top <= triggerY && rect.bottom > triggerY * 0.45) {
        activeId = id;
      }
    }

    // Ensure the final section highlights when scrolled to page bottom
    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 12;
    if (atBottom) {
      activeId = sections[sections.length - 1].id;
    }

    setActiveLink(activeId);
  };

  updateActiveSection();
  window.addEventListener(
    "scroll",
    () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(updateActiveSection);
      }
    },
    { passive: true }
  );
  window.addEventListener("resize", updateActiveSection, { passive: true });
}
