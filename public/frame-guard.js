// Fallback frame denial when X-Frame-Options or CSP frame-ancestors are not
// applied (for example, static previews that ignore public/_headers). The
// frontend Worker sets frame-ancestors in proxy.ts. The app is never embedded,
// so hide the page when it is inside a frame.
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
}
