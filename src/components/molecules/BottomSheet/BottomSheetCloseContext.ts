// React
import { createContext, useContext } from "react"

export const BottomSheetCloseContext = createContext<(() => void) | null>(null)

export const useBottomSheetClose = () => useContext(BottomSheetCloseContext)