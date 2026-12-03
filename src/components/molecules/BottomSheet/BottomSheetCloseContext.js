// React
import { createContext, useContext } from "react"

export const BottomSheetCloseContext = createContext(null)

export const useBottomSheetClose = () => useContext(BottomSheetCloseContext)