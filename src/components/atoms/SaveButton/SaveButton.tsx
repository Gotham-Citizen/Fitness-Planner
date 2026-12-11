import { useEffect, useRef, useState } from "react"

import type { ReactNode } from "react"

import "./SaveButton.css"

// 成功动画总时长：收缩成圆 200ms → 对勾 350ms → 光圈 480ms，结束后再调用 onDone
const DONE_DELAY = 1300

export type SaveButtonProps = {
  children?: ReactNode
  onDone?: () => void
  ariaLabel?: string
  className?: string
  /** Accepted for markup parity with Button; the element is always a button. */
  type?: "button" | "submit" | "reset"
}

export const SaveButton = ({ children, onDone, ariaLabel, className = "", type = "button" }: SaveButtonProps) => {
  const ref = useRef<HTMLButtonElement | null>(null)
  const timer = useRef<number | null>(null)
  const [phase, setPhase] = useState("idle") // idle | success

  // 卸载时清理定时器，防止内存泄漏或重复跳转
  useEffect(() => () => clearTimeout(timer.current ?? undefined), [])

  const handleClick = () => {
    if (phase !== "idle") return
    const el = ref.current
    if (el) {
      // 先把当前宽度固定成 px，这样 width 才能被过渡平滑接管。圆的直径取
      // 按钮自身高度，保证宽高相等，切换时也不会撑动周围布局。
      el.style.setProperty("--save-circle", `${el.offsetHeight}px`)
      el.style.width = `${el.offsetWidth}px`
      void el.offsetWidth // 强制回流，确保起始值生效
    }
    setPhase("success")
    timer.current = setTimeout(() => onDone?.(), DONE_DELAY)
  }

  return (
    <button
      ref={ref}
      type={type}
      className={`save-btn ${phase === "success" ? "is-success" : ""} ${className}`}
      onClick={handleClick}
      aria-label={ariaLabel}
      aria-busy={phase === "success"}
      disabled={phase === "success"}
    >
      <span className="save-btn-label">{children}</span>
      <svg className="save-btn-check" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 12.5l4 4 8-9" pathLength="1" />
      </svg>
      <span className="save-btn-halo" aria-hidden="true" />
    </button>
  )
}