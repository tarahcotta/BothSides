// The home page is one static HTML file that serves every hash route
// (/#sign-in, /#new-case, …). The server can't see the hash, so it always
// renders the home view. Two pieces keep that from showing up as a flash:
//
// 1. HASH_ROUTE_SCRIPT runs in <head> before first paint. When the hash names
//    another view, it marks <html> so CSS hides the server-rendered home view.
// 2. The app hydrates as home (matching the server), switches to the hash
//    view, then calls clearHashRoutePending() to remove the mark.
//
// If the app's JavaScript never loads, a CSS fallback shows home after a few
// seconds, so the page is never stuck blank.

export const HASH_ROUTE_ATTRIBUTE = "data-hash-route"

export type HashRoute = { path: string; params: URLSearchParams }

export function parseHashRoute(hash: string): HashRoute {
  const [path, query = ""] = hash.replace(/^#/, "").split("?")
  return { path: path || "home", params: new URLSearchParams(query) }
}

export const HASH_ROUTE_SCRIPT = `(function(){try{var l=window.location;if(l.pathname!=="/")return;var p=l.hash.slice(1).split("?")[0];if(p&&p!=="home")document.documentElement.setAttribute(${JSON.stringify(HASH_ROUTE_ATTRIBUTE)},"pending")}catch(e){}})()`

export function clearHashRoutePending() {
  document.documentElement.removeAttribute(HASH_ROUTE_ATTRIBUTE)
}
