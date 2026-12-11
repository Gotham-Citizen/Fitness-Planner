/**
 * Inline `style` objects in this app frequently set CSS custom properties
 * (`style={{ "--tx": "12px" }}`) to hand values to keyframes and transitions.
 * React's `CSSProperties` has no index signature, so TS rejects every one of
 * them. This augmentation adds the standard template-literal signature.
 */
import "react"

declare module "react" {
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined
  }
}
