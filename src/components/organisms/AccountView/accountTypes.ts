// Types
import type { useAccountEditor } from "./useAccountEditor"

/** The account page's editor state and handlers, as the hook returns them. */
export type AccountEditor = ReturnType<typeof useAccountEditor>

/** The profile patch every account action writes. */
export type ProfilePatch = Record<string, unknown>
