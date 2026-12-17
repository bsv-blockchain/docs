/*
 * The cookie banner and Google Tag Manager for the docs, the same as on
 * bsvblockchain.com, so the docs and the rest of the site ask once and behave
 * the same way.
 *
 * Writedocs inlines every .js file in this project at the end of <body>, so
 * this runs on every page with no entry in writedocs.json. Its partner is the
 * one `scripts.head` entry in writedocs.json, which sets Google's consent
 * mode to denied before anything else and loads the container only for a
 * reader who has already accepted. A reader who has not accepted never
 * contacts Google.
 *
 * - Accept: grants `analytics_storage`, pushes `analytics-activated` (the
 *   event the container's paused consent tags listen for) and loads the
 *   container. Advertising storage is never granted.
 * - Reject: deletes any `_ga` cookies; from the next page load nothing is
 *   loaded from Google.
 * - The answer is stored in localStorage under `bsv-analytics-consent`, the
 *   key bsvblockchain.com uses. Served at bsvblockchain.com/docs, the docs
 *   share that origin, so an answer given on either is honoured on both.
 * - "Cookie settings" is added to the docs footer, so the answer can be
 *   changed as easily as it was given.
 *
 * The pages change by client-side navigation (Astro's ClientRouter), which
 * replaces <body>, so the footer button and an unanswered banner are put back
 * on every `astro:page-load`. The banner's entrance plays once per visit, not
 * on every page change.
 *
 * Container GTM-KTZ2RQKW is marketing's; GA4 and its events are configured
 * there. The banner's words are bsvblockchain.com's (its content review,
 * C36), and its privacy policy covers the docs.
 */
(function () {
  if (window.__bsvConsent) return;
  window.__bsvConsent = true;

  var KEY = "bsv-analytics-consent";
  var GTM_SRC = "https://www.googletagmanager.com/gtm.js?id=GTM-KTZ2RQKW";
  var PRIVACY = "https://bsvblockchain.com/privacy-policy";
  var SETTINGS_ID = "bsv-cookie-settings";
  var BANNER_ID = "bsv-consent";
  var reopened = false;
  var animated = false;

  // Google's gtag: it must push the `arguments` object itself, or GTM ignores it.
  function gtag() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  }

  function read() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "granted" || value === "denied" ? value : null;
    } catch (e) {
      return null;
    }
  }

  function loadGtm() {
    if (document.querySelector('script[src="' + GTM_SRC + '"]')) return;
    gtag("js", new Date());
    var script = document.createElement("script");
    script.async = true;
    script.src = GTM_SRC;
    document.head.appendChild(script);
  }

  // GA writes its cookies to the widest domain it may, so try every suffix.
  function clearAnalyticsCookies() {
    var parts = location.hostname.split(".");
    var domains = [""];
    for (var i = 0; i < parts.length - 1; i += 1) domains.push("; domain=." + parts.slice(i).join("."));
    document.cookie.split(";").forEach(function (pair) {
      var name = pair.split("=")[0].trim();
      if (name !== "_ga" && name.indexOf("_ga_") !== 0 && name !== "_gid") return;
      domains.forEach(function (domain) {
        document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + domain;
      });
    });
  }

  function reducedMotion() {
    return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function choose(value) {
    var wasReopened = reopened;
    try {
      localStorage.setItem(KEY, value);
    } catch (e) {
      /* Private mode: the choice holds for this page and is asked again. */
    }
    gtag("consent", "update", { analytics_storage: value });
    if (value === "granted") {
      window.dataLayer.push({ event: "analytics-activated" });
      loadGtm();
    } else {
      clearAnalyticsCookies();
    }
    reopened = false;

    var banner = document.getElementById(BANNER_ID);
    var finish = function () {
      if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
      if (wasReopened) {
        var settings = document.getElementById(SETTINGS_ID);
        if (settings) settings.focus();
      }
    };
    if (!banner || reducedMotion()) return finish();
    banner.querySelector(".bsv-consent__card").setAttribute("data-leaving", "");
    banner.querySelectorAll("button").forEach(function (b) {
      b.disabled = true;
    });
    window.setTimeout(finish, 200);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function render(focus) {
    if (document.getElementById(BANNER_ID)) return;

    var wrap = el("div", "bsv-consent");
    wrap.id = BANNER_ID;

    var card = el("section", "bsv-consent__card");
    card.tabIndex = -1;
    card.setAttribute("aria-labelledby", "bsv-consent-title");
    card.setAttribute("aria-describedby", "bsv-consent-body");
    if (animated) card.setAttribute("data-still", "");
    animated = true;

    var glint = el("span", "bsv-consent__glint");
    glint.setAttribute("aria-hidden", "true");

    var title = el("h2", "bsv-consent__title", "Allow analytics cookies?");
    title.id = "bsv-consent-title";

    var body = el(
      "p",
      "bsv-consent__body",
      "Google Analytics cookies show BSV Association which pages and links are used. They are set only if you accept, and Cookie settings at the foot of every page changes the answer. ",
    );
    body.id = "bsv-consent-body";
    var link = el("a", null, "Privacy Policy");
    link.href = PRIVACY;
    body.appendChild(link);

    var actions = el("div", "bsv-consent__actions");
    var reject = el("button", "bsv-consent__button", "Reject");
    reject.type = "button";
    reject.addEventListener("click", function () {
      choose("denied");
    });
    var accept = el("button", "bsv-consent__button", "Accept");
    accept.type = "button";
    accept.addEventListener("click", function () {
      choose("granted");
    });
    actions.appendChild(reject);
    actions.appendChild(accept);

    card.appendChild(glint);
    card.appendChild(el("p", "bsv-consent__eyebrow", "Cookies"));
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(actions);
    wrap.appendChild(card);
    document.body.appendChild(wrap);

    if (focus) card.focus();
  }

  // "Cookie settings" at the foot of the docs footer.
  function addSettingsButton() {
    if (document.getElementById(SETTINGS_ID)) return;
    var footer = document.querySelector(".wd-footer-inner");
    if (!footer) return;
    var row = el("div", "bsv-cookie-settings-row");
    var button = el("button", "bsv-cookie-settings", "Cookie settings");
    button.id = SETTINGS_ID;
    button.type = "button";
    button.addEventListener("click", function () {
      reopened = true;
      var open = document.getElementById(BANNER_ID);
      if (open) open.querySelector(".bsv-consent__card").focus();
      else render(true);
    });
    row.appendChild(button);
    footer.appendChild(row);
  }

  function init() {
    addSettingsButton();
    if (reopened || read() === null) render(reopened);
  }

  document.addEventListener("astro:page-load", init);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
