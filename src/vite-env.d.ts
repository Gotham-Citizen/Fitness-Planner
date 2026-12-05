/// <reference types="vite/client" />

/** Public (browser-visible) Vite variables. Secrets must never be VITE_*. */
interface ImportMetaEnv {
  /** Absolute origin of the deployed API Worker, e.g. https://api.example.com */
  readonly VITE_API_BASE?: string
  /** Asset base path override used by the Pages build. */
  readonly VITE_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
