"use client"

// React
import { useSyncExternalStore } from "react"

// App
import { App } from "../src/app/App"

// Utils
import "../src/utils/i18n"

// Styles
import "../src/index.css"

// The app reads localStorage and window while it renders, so the server
// snapshot stays empty and the real UI mounts after hydration.
const subscribe = () => () => {}
const getClientSnapshot = () => true
const getServerSnapshot = () => false

export const AppClient = () => {
  const hydrated = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot)

  return <div id="root">{hydrated ? <App /> : null}</div>
}
