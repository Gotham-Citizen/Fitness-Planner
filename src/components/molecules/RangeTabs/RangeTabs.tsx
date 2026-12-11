/** One range tab: an id compared against `value`, plus a label or a render hook. */
export type RangeTabOption = { id: string | number; label?: string }

export type RangeTabsProps<T extends RangeTabOption> = {
  options?: T[]
  value: T["id"]
  onChange: (id: T["id"]) => void
  ariaLabel?: string
  renderLabel?: (option: T) => string
}

/**
 * Shared range/window tab row (`.balance-tabs`). Options carry `{ id }` plus
 * either a plain `label` or anything `renderLabel` understands (e.g. i18n keys).
 *
 * A single-select button group, not a tablist: the row filters the view below
 * it in place, so there is no tabpanel to point `aria-controls` at.
 */
export const RangeTabs = <T extends RangeTabOption,>({
  options,
  value,
  onChange,
  ariaLabel,
  renderLabel,
}: RangeTabsProps<T>) => {
  return (
    <div className="balance-tabs" role="group" aria-label={ariaLabel}>
      {(options || []).map((o: T) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          className={`balance-tab ${value === o.id ? "is-active" : ""}`}
          onClick={() => onChange(o.id)}
        >
          {renderLabel ? renderLabel(o) : o.label}
        </button>
      ))}
    </div>
  )
}
