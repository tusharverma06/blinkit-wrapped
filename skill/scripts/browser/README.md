interceptor.js is the extension's page-world capture script, copied unchanged.
It posts order-API JSON responses with window.postMessage({__groceryBudget: true, url, status, body}).
bridge.js is NOT reused: it depends on chrome.runtime. The scroll and "load more" loop must be
re-implemented in the injected page script. See references/fetch.md.
