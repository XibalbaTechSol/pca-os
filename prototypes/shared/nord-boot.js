/* Nurse Rachel mockups — single source of truth for the Nord CDN.
 * Classic script; self-locates so every page (any folder depth) includes
 * exactly one line: <script src=".../shared/nord-boot.js"></script>.
 * To publish as a claude.ai Artifact, flip CDN to the jsDelivr base below. */
(function () {
  var me = document.currentScript;
  var base = me.src.replace(/[^\/]*$/, ""); // the shared/ directory, absolute
  var CDN = "https://nordcdn.net/ds"; // publish swap: "https://cdn.jsdelivr.net/npm/@nordhealth"
  var JSDELIVR = false; // set true to resolve against jsDelivr package paths instead

  function css(href, opts) {
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    if (opts && opts.cross) l.crossOrigin = "anonymous";
    if (opts && opts.id) l.id = opts.id;
    document.head.appendChild(l);
    return l;
  }
  function path(pkg, ver, file) {
    return JSDELIVR
      ? "https://cdn.jsdelivr.net/npm/@nordhealth/" + pkg + "@" + ver + "/" + file
      : CDN + "/" + pkg + "/" + ver + "/" + file;
  }

  // NOTE: SRI integrity omitted intentionally — the hashes published on the
  // Nord docs page did not match the served bytes and blocked loading. crossorigin
  // is kept. Re-add integrity only with hashes computed from the actual files.
  css(path("fonts", "3.0.5", "fonts.css"), { cross: true });
  css(path("css", "5.3.2", "nord.min.css"), { cross: true });
  css(path("themes", "10.0.6", "nord.css"), { id: "nord-theme", cross: true });
  css(base + "tokens.css");
  css(base + "shell.css");

  var mod = document.createElement("script");
  mod.type = "module";
  mod.src = path("components", "5.5.2", "index.js");
  mod.crossOrigin = "anonymous";
  document.head.appendChild(mod);

  var appMod = document.createElement("script");
  appMod.type = "module";
  appMod.src = base + "app.js";
  document.head.appendChild(appMod);

  // expose the theme base so app.js can swap light/dark without re-deriving it
  window.__nordThemeBase = { path: path, JSDELIVR: JSDELIVR };
})();
