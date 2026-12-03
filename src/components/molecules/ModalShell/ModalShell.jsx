// React
import { useRef } from "react"

// Hooks
import { useDialogFocus, useDialogMotion, useEscapeToClose } from "../../../hooks/index.js"

// Components
import { Button } from "../../atoms/index.js"

/**
 * Shared modal shell: overlay + dialog + header (title + icon close) +
 * body + footer. `bodyAs`/`bodyProps` cover the form-body case
 * (CustomExerciseForm); `footerInsideBody` keeps submit footers inside it.
 *
 * Escape closes the topmost overlay via the shared dismiss stack, so sheets
 * opened on top of the modal close first. Focus is trapped inside the dialog,
 * the background is inert, and focus returns to the opener on close.
 *
 * `footer` accepts a node or a render function that receives the animated
 * `requestClose`, so footer close buttons fade the mask/card out too.
 */
export const ModalShell = ({
  dialogClassName,
  label,
  title,
  titleAs: Title = "span",
  titleClassName = "modal-title",
  onClose,
  closeLabel,
  showCloseButton = true,
  bodyAs: Body = "div",
  bodyClassName = "modal-body",
  bodyProps,
  footerClassName = "modal-footer",
  footer,
  footerInsideBody = false,
  children,
}) => {
  const dialogRef = useRef(null)
  const { closing, closeWith } = useDialogMotion()
  const requestClose = () => closeWith(onClose)

  useEscapeToClose(requestClose)
  useDialogFocus(dialogRef)

  const footerContent =
    typeof footer === "function" ? footer(requestClose) : footer
  const footerNode = footerContent ? (
    <div className={footerClassName}>{footerContent}</div>
  ) : null

  return (
    <div className="modal-overlay" onClick={requestClose}>
      <div
        className={closing ? "modal-overlay-bg is-closing" : "modal-overlay-bg"}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        className={`modal${dialogClassName ? ` ${dialogClassName}` : ""}${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        {...(label ? { "aria-label": label } : {})}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <Title className={titleClassName}>{title}</Title>
          {showCloseButton ? (
            <Button variant="icon" onClick={requestClose} aria-label={closeLabel}>
              ✕
            </Button>
          ) : null}
        </div>
        <Body className={bodyClassName} {...bodyProps}>
          {children}
          {footerInsideBody ? footerNode : null}
        </Body>
        {footerInsideBody ? null : footerNode}
      </div>
    </div>
  )
}
