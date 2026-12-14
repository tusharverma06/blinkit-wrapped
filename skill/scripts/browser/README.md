interceptor.js is the extension's page-world capture script, copied unchanged.
It posts order-API JSON responses with window.postMessage({__groceryBudget: true, url, status, body}).
../capture.mjs loads it before the page starts and does the scrolling. See references/fetch.md.
