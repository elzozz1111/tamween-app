/* Toggleable navigation drawer - متوصّل مع sidebar.css على #sideNav */
(function () {
  "use strict";
  try {
    var styleLink = document.createElement("link");
    styleLink.rel = "stylesheet";
    styleLink.href = "sidebar.css?v=5";
    document.head.appendChild(styleLink);

    function setup() {
      try {
        var nav = document.getElementById("sideNav");
        var title = document.querySelector(".desktop-app-title");
        var header = document.querySelector(".app-header .header-content");
        if (!nav || !title || !header) return;

        document.body.classList.add("toggle-app-sidebar");
        nav.classList.add("side-nav");
        nav.setAttribute("aria-label", "التنقل الرئيسي");
        nav.setAttribute("aria-hidden", "true");

        var toggle = document.getElementById("sidebarToggleButton");
        if (!toggle) {
          toggle = document.createElement("button");
          toggle.id = "sidebarToggleButton";
          toggle.className = "sidebar-toggle-button";
          toggle.type = "button";
          toggle.textContent = "☰";
          toggle.setAttribute("aria-label", "فتح القائمة الجانبية");
          toggle.setAttribute("aria-controls", "sideNav");
          toggle.setAttribute("aria-expanded", "false");
          header.insertBefore(toggle, title);
        }

        var dismiss = document.getElementById("sidebarDismissLayer");
        if (!dismiss) {
          dismiss = document.createElement("button");
          dismiss.id = "sidebarDismissLayer";
          dismiss.type = "button";
          dismiss.setAttribute("aria-label", "إغلاق القائمة الجانبية");
          dismiss.tabIndex = -1;
          document.body.appendChild(dismiss);
        }

        function closeDrawer() {
          document.body.classList.remove("sidebar-open");
          nav.setAttribute("aria-hidden", "true");
          toggle.setAttribute("aria-expanded", "false");
          toggle.setAttribute("aria-label", "فتح القائمة الجانبية");
        }
        function openDrawer() {
          document.body.classList.add("sidebar-open");
          nav.setAttribute("aria-hidden", "false");
          toggle.setAttribute("aria-expanded", "true");
          toggle.setAttribute("aria-label", "إغلاق القائمة الجانبية");
        }
        function toggleDrawer() {
          if (document.body.classList.contains("sidebar-open")) closeDrawer();
          else openDrawer();
        }

        toggle.addEventListener("click", toggleDrawer);
        var mobileMenu = document.getElementById("mobileMenuButton");
        if (mobileMenu) mobileMenu.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopImmediatePropagation();
          toggleDrawer();
        }, true);
        dismiss.addEventListener("click", closeDrawer);
        nav.addEventListener("click", function (event) {
          if (event.target.closest(".nav-item")) closeDrawer();
        });
        document.addEventListener("keydown", function (event) {
          if (event.key === "Escape") closeDrawer();
        });

        function updateHeaderHeight() {
          var appHeader = document.querySelector(".app-header");
          if (appHeader) document.documentElement.style.setProperty("--sidebar-header-height", Math.ceil(appHeader.getBoundingClientRect().height) + "px");
        }
        updateHeaderHeight();
        if (typeof ResizeObserver === "function") new ResizeObserver(updateHeaderHeight).observe(document.querySelector(".app-header"));
        else window.addEventListener("resize", updateHeaderHeight);
        closeDrawer();
      } catch (error) {
        console.warn("Sidebar setup failed.", error);
      }
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
    else setup();
  } catch (error) {
    console.warn("Sidebar could not start.", error);
  }
})();