/**
 * Public (browser-visible) Next.js build variable. vinext inlines it at build
 * time. Secrets must never be NEXT_PUBLIC_*.
 */
declare const process: {
  env: {
    /** Absolute origin of the deployed API Worker, e.g. https://api.example.com */
    readonly NEXT_PUBLIC_API_BASE?: string
  }
}
