// React
import { useEffect, useRef, useState } from "react"

import type { RefObject } from "react"

/**
 * True once the element has entered the viewport, and stays true afterwards.
 * The journal cards use it to start their awakening animation when the reader
 * scrolls to them instead of while they are still below the fold. Without an
 * IntersectionObserver the value starts true, so the content is never hidden.
 */
/**
 * `T` is the element the caller attaches the ref to, so `ref={ref}` type-checks
 * against that tag (`useInView<HTMLDivElement>()` for a div, the default for a
 * section).
 */
export const useInView = <T extends HTMLElement = HTMLElement>({
  threshold = 0.25,
  rootMargin = "0px 0px -10% 0px",
}: { threshold?: number; rootMargin?: string } = {}): [RefObject<T | null>, boolean] => {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(() => typeof IntersectionObserver !== "function")

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver !== "function") return undefined
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      setInView(true)
      observer.disconnect()
    }, { threshold, rootMargin })
    observer.observe(el)
    return () => observer.disconnect()
  }, [threshold, rootMargin])

  return [ref, inView]
}
