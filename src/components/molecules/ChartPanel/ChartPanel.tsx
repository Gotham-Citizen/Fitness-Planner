import type { ReactNode } from "react"

export type ChartPanelProps = {
  ariaLabel: string
  children: ReactNode
}

/** Accessible chart container (`.chart` + role=img label) wrapping a chart. */
export const ChartPanel = ({ ariaLabel, children }: ChartPanelProps) => {
  return (
    <div className="chart" role="img" aria-label={ariaLabel}>
      {children}
    </div>
  )
}
