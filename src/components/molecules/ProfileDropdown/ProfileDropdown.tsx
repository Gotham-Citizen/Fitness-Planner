// React
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

// Libraries
import { useTranslation } from "react-i18next"

// Hooks
import { useEscapeToClose } from "../../../hooks/index"

// Styles
import "./ProfileDropdown.css"

// Constants
const MENU_ICONS: Record<MenuIconName, { filled: boolean; content: ReactNode }> = {
  friends: {
    filled: false,
    content: (
      <>
        <path d="M16 19c0-2.2-1.8-4-4-4H6c-2.2 0-4 1.8-4 4" />
        <circle cx="9" cy="7" r="3" />
        <path d="M22 19c0-1.8-1.2-3.4-2.8-3.9" />
        <path d="M16.5 4.2a3 3 0 0 1 0 5.6" />
      </>
    ),
  },
  shop: {
    filled: false,
    content: (
      <>
        <path d="M5 8h14l-1.4 12H6.4L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        <path d="M9.5 12.5h5" />
      </>
    ),
  },
  // "User setting" by Neuicons, MIT:
  // https://www.svgrepo.com/svg/487974/user-setting/
  account: {
    filled: true,
    content: (
      <path d="M2,21h8a1,1,0,0,0,0-2H3.071A7.011,7.011,0,0,1,10,13a5.044,5.044,0,1,0-3.377-1.337A9.01,9.01,0,0,0,1,20,1,1,0,0,0,2,21ZM10,5A3,3,0,1,1,7,8,3,3,0,0,1,10,5ZM22.546,15.6h-.707a.468.468,0,0,1-.428-.3l0-.006a.467.467,0,0,1,.089-.516l.5-.5a.454.454,0,0,0,0-.643l-.63-.63a.454.454,0,0,0-.643,0l-.5.5a.467.467,0,0,1-.516.089l-.006,0a.468.468,0,0,1-.3-.428v-.707A.454.454,0,0,0,18.946,12h-.892a.454.454,0,0,0-.454.454v.707a.468.468,0,0,1-.3.428l-.006,0a.467.467,0,0,1-.516-.089l-.5-.5a.454.454,0,0,0-.643,0l-.63.63a.454.454,0,0,0,0,.643l.5.5a.467.467,0,0,1,.089.516l0,.006a.468.468,0,0,1-.428.3h-.707a.454.454,0,0,0-.454.454v.892a.454.454,0,0,0,.454.454h.707a.468.468,0,0,1,.428.3l0,.006a.467.467,0,0,1-.089.516l-.5.5a.454.454,0,0,0,0,.643l.63.63a.454.454,0,0,0,.643,0l.5-.5a.467.467,0,0,1,.516-.089l.006,0a.468.468,0,0,1,.3.428v.707a.454.454,0,0,0,.454.454h.892a.454.454,0,0,0,.454-.454v-.707a.468.468,0,0,1,.3-.428l.006,0a.467.467,0,0,1,.516.089l.5.5a.454.454,0,0,0,.643,0l.63-.63a.454.454,0,0,0,0-.643l-.5-.5a.467.467,0,0,1-.089-.516l0-.006a.468.468,0,0,1,.428-.3h.707A.454.454,0,0,0,23,16.946v-.892A.454.454,0,0,0,22.546,15.6ZM18.5,17.85a1.35,1.35,0,1,1,1.35-1.35A1.349,1.349,0,0,1,18.5,17.85Z" />
    ),
  },
}

type MenuIconName = "friends" | "shop" | "account"

const MenuIcon = ({ name }: { name: MenuIconName }) => {
  const { filled, content } = MENU_ICONS[name]

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={filled ? undefined : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {content}
    </svg>
  )
}

/**
 * Small greeting-triggered menu used by the header. Replaces the old direct
 * jump to Account with two explicit destinations: Friends and Account.
 */
export type ProfileDropdownProps = {
  /** Extra class for the greeting trigger button. */
  triggerClassName?: string
  ariaLabel?: string | null
  children?: ReactNode
  /** Shows the "new friends" dot on the Friends item. */
  hasAlert?: boolean
  onFriends?: () => void
  onShop?: () => void
  onAccount?: () => void
}

export const ProfileDropdown = ({
  triggerClassName = "",
  ariaLabel = null,
  children,
  hasAlert = false,
  onFriends,
  onShop,
  onAccount,
}: ProfileDropdownProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const menuId = useId()

  useEscapeToClose(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, open)

  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus()
  }, [open])

  // Click-outside is an external DOM concern, so it belongs in an effect.
  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [open])

  const choose = (action?: () => void) => () => {
    setOpen(false)
    action?.()
  }

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")]
    if (items.length === 0) return
    const index = items.indexOf(document.activeElement as HTMLElement)
    const focus = (next: number) => {
      event.preventDefault()
      items[(next + items.length) % items.length]?.focus()
    }
    if (event.key === "ArrowDown") focus(index + 1)
    else if (event.key === "ArrowUp") focus(index - 1)
    else if (event.key === "Home") focus(0)
    else if (event.key === "End") focus(items.length - 1)
  }

  return (
    <div className="profile-dropdown" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-label={ariaLabel || t("nav.accountMenu")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        {children}
      </button>
      {open ? (
        <div
          ref={menuRef}
          className="profile-dropdown-menu"
          id={menuId}
          role="menu"
          onKeyDown={handleMenuKeyDown}
        >
          <button type="button" role="menuitem" className="profile-dropdown-item" onClick={choose(onFriends)}>
            <MenuIcon name="friends" />
            <span>{t("nav.friends")}</span>
            {hasAlert ? (
              <>
                <span className="profile-dropdown-dot" aria-hidden="true" />
                <span className="visually-hidden">{t("nav.friendsAlert")}</span>
              </>
            ) : null}
          </button>
          <button type="button" role="menuitem" className="profile-dropdown-item" onClick={choose(onShop)}>
            <MenuIcon name="shop" />
            <span>{t("nav.pointsShop")}</span>
          </button>
          <button type="button" role="menuitem" className="profile-dropdown-item" onClick={choose(onAccount)}>
            <MenuIcon name="account" />
            <span>{t("nav.accountSettings")}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}
