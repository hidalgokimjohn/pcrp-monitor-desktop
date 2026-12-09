// ===================================================================
// ROUTER — which module draws which page.
//
// This replaces a hand-maintained if/else in app.js that every new page
// had to be added to, in a file that page's code did not live in. A page
// module now says so itself, next to its own render function, and the
// shell only looks the page up.
// ===================================================================

var PAGES = Object.create(null);
var PAGE_FALLBACK = 'settings';

/**
 * Claim a page name. def.render() draws it; def.owner names the module, so a
 * double registration can say who got there first.
 *
 *   registerPage('kpis', { owner: 'kpis.js', render: renderKpis });
 */
function registerPage(name, def) {
  if (!name || typeof name !== 'string') throw new Error('registerPage: a page needs a name.');
  if (!def || typeof def.render !== 'function') throw new Error('registerPage: "' + name + '" needs a render function.');
  if (PAGES[name]) {
    throw new Error('registerPage: "' + name + '" is already registered by ' + (PAGES[name].owner || 'another module') +
      '; ' + (def.owner || 'this module') + ' cannot claim it too.');
  }
  PAGES[name] = def;
}

/** The page STATE.page names, or the fallback when it names nothing known. */
function pageFor(name) {
  return PAGES[name] || PAGES[PAGE_FALLBACK] || null;
}

/** Every registered page name, for the build guard and for debugging. */
function registeredPages() { return Object.keys(PAGES).sort(); }
