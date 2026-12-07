// React
import { useState } from "react"

// Libraries
import { useTranslation } from "react-i18next"
import type { ChangeEvent, FormEvent } from "react"

// Components
import { Button, TextInput } from "../../atoms/index"

// Utils
import { isValidEmail } from "../../../utils/index"

import type { FriendContact } from "../../../types/social"

// Styles
import "./AddFriendForm.css"

// Friend codes are `fp-` + 12 hex characters; accept the bare alphanumeric
// form too, in case someone strips the prefix when sharing it.
const CODE_PATTERN = /^[a-z0-9][a-z0-9-]{3,}$/i

/**
 * Lookup step: one field that takes either an email address or a friend code.
 * It finds a public profile first; the request is only sent from the profile
 * card's Add button.
 */
/** What the lookup form receives. */
export type AddFriendFormProps = {
  busy?: boolean
  searching?: boolean
  onSubmit?: (contact: FriendContact) => unknown
}

export const AddFriendForm = ({ busy = false, searching = false, onSubmit }: AddFriendFormProps) => {
  const { t } = useTranslation()
  const [contact, setContact] = useState("")
  const [error, setError] = useState<string | null>(null)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = contact.trim()
    if (value.includes("@")) {
      if (!isValidEmail(value)) {
        setError(t("friends.invalidContact"))
        return
      }
      setError(null)
      Promise.resolve(onSubmit?.({ email: value })).catch(() => {})
      return
    }
    if (!CODE_PATTERN.test(value)) {
      setError(t("friends.invalidContact"))
      return
    }
    setError(null)
    Promise.resolve(onSubmit?.({ code: value })).catch(() => {})
  }

  return (
    <form className="add-friend-form" onSubmit={submit}>
      <TextInput
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={contact}
        placeholder={t("friends.emailOrCodePh")}
        aria-label={t("friends.emailOrCodeLabel")}
        disabled={busy || searching}
        onChange={(event: ChangeEvent<HTMLInputElement>) => setContact(event.target.value)}
      />
      {error ? <p className="add-friend-error" role="alert">{error}</p> : null}
      <Button type="submit" disabled={busy || searching}>
        {searching ? t("friends.searching") : t("friends.search")}
      </Button>
    </form>
  )
}
