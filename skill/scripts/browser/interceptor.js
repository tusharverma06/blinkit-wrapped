// Runs in the PAGE's own JavaScript world (manifest: "world": "MAIN").
// It watches the responses the site itself receives and copies the ones about
// orders to the extension. It never sends requests of its own and never reads
// cookies or tokens - the site does all the authenticated work.
(() => {
  if (window.__gbInterceptorInstalled) return;
  window.__gbInterceptorInstalled = true;

  const ORDER_URL = /order/i;
  const MAX_BODY = 8 * 1024 * 1024;

  function forward(url, status, text) {
    if (!text || text.length > MAX_BODY) return;
    const t = text.trimStart();
    if (t[0] !== "{" && t[0] !== "[") return; // JSON only
    window.postMessage({ __groceryBudget: true, url: String(url), status, body: text }, window.location.origin);
  }

  // fetch
  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = async function (...args) {
      const res = await origFetch.apply(this, args);
      try {
        const url = res.url || (args[0] && (args[0].url || args[0])) || "";
        if (ORDER_URL.test(url) && res.ok) {
          res.clone().text().then((t) => forward(url, res.status, t)).catch(() => {});
        }
      } catch (_) { /* never break the site */ }
      return res;
    };
  }

  // XMLHttpRequest
  const XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    const origOpen = XHR.open;
    const origSend = XHR.send;
    XHR.open = function (method, url, ...rest) {
      this.__gbUrl = url;
      return origOpen.call(this, method, url, ...rest);
    };
    XHR.send = function (...args) {
      try {
        if (ORDER_URL.test(this.__gbUrl || "")) {
          this.addEventListener("load", () => {
            try {
              if (this.status < 200 || this.status >= 300) return;
              let text = null;
              if (this.responseType === "" || this.responseType === "text") text = this.responseText;
              else if (this.responseType === "json" && this.response) text = JSON.stringify(this.response);
              forward(this.responseURL || this.__gbUrl, this.status, text);
            } catch (_) {}
          });
        }
      } catch (_) {}
      return origSend.apply(this, args);
    };
  }
})();
