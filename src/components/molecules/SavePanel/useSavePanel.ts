import { useEffect, useRef, useState } from "react"

import type { FormEvent } from "react"

import type { CreateListFromSaveResult, CreateListResult } from "../../../hooks/useWorkoutLists"

import type { PendingRename } from "./RenameConfirm"

import type { WorkoutList } from "../../../types/workout"

/** The three list actions the save panel needs from the app shell. */
export type UseSavePanelArgs = {
  onAddToList: (listId: string) => unknown
  onCreateList: (name: string) => Promise<CreateListFromSaveResult>
  onRenameList?: (id: string, name: string) => Promise<WorkoutList | CreateListResult | null>
}

/**
 * Create-list / duplicate-rename state for the save panel.
 *
 * `onCreateList` may answer with a new id (legacy), `{ status }`, or a
 * conflict the user has to resolve by renaming; this hook owns that question
 * and the row highlight that points at the list it is about.
 */
export const useSavePanel = ({ onAddToList, onCreateList, onRenameList }: UseSavePanelArgs) => {
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState("")
  const [added, setAdded] = useState<Record<string, boolean>>({})
  const [pendingRename, setPendingRename] = useState<PendingRename | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  // 新建列表失败后提交按钮变红并保持可点，点击即重新提交。
  const [failed, setFailed] = useState(false)
  const [resolving, setResolving] = useState(false)
  const rowRefs = useRef<Record<string, HTMLLIElement>>({})
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const confirmYesRef = useRef<HTMLButtonElement | null>(null)

  const busy = renaming || resolving

  const flashHighlight = (id: string | null | undefined) => {
    if (!id) return
    setHighlightId(id)
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    highlightTimer.current = setTimeout(() => setHighlightId(null), 1600)
  }

  useEffect(() => () => {
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
  }, [])

  // Roll to the matching list when a case-only duplicate is typed.
  useEffect(() => {
    if (!pendingRename) return
    const el = rowRefs.current[pendingRename.existing.id]
    if (el?.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
    const t = setTimeout(() => confirmYesRef.current?.focus?.(), 350)
    return () => clearTimeout(t)
  }, [pendingRename])

  const resetCreate = () => {
    setName("")
    setShowCreate(false)
    setPendingRename(null)
  }

  const scrollToRow = (id: string) => {
    const el = rowRefs.current[id]
    if (el?.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
    flashHighlight(id)
  }

  const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || busy) return
    setFailed(false)
    const result = await onCreateList(trimmed)
    // Backwards compatibility: legacy callers returned the new id string.
    if (typeof result === "string") {
      if (result) setAdded((a) => ({ ...a, [result]: true }))
      resetCreate()
      return
    }
    if (result && result.status === "created" && result.list) {
      setAdded((a) => ({ ...a, [result.list.id]: true }))
      resetCreate()
      return
    }
    if (result && result.status === "created" && result.id) {
      setAdded((a) => ({ ...a, [result.id]: true }))
      resetCreate()
      return
    }
    if (result && result.status === "conflict") {
      // Keep the create form open; the question lives on the matching row.
      flashHighlight(result.existing.id)
      setPendingRename({ existing: result.existing, proposed: result.proposed })
      return
    }
    if (result && result.status === "duplicate" && result.existing) {
      // Exact duplicate: auto-add with no question.
      try {
        setResolving(true)
        scrollToRow(result.existing.id)
        await onAddToList(result.existing.id)
        setAdded((a) => ({ ...a, [result.existing.id]: true }))
        resetCreate()
      } finally {
        setResolving(false)
      }
      return
    }
    // error: App already toasted (workouts flow); keep the form open and let
    // the submit button offer the retry.
    if (result?.status === "error") setFailed(true)
  }

  const handleConfirmRename = async () => {
    if (!pendingRename || !onRenameList || busy) return
    try {
      setRenaming(true)
      const updated = await onRenameList(pendingRename.existing.id, pendingRename.proposed)
      if (updated && "id" in updated) {
        await onAddToList(updated.id)
        setAdded((a) => ({ ...a, [updated.id]: true }))
        flashHighlight(updated.id)
        resetCreate()
      } else {
        setPendingRename(null)
      }
    } finally {
      setRenaming(false)
    }
  }

  const handleDeclineRename = async () => {
    if (!pendingRename || busy) return
    try {
      setResolving(true)
      await onAddToList(pendingRename.existing.id)
      setAdded((a) => ({ ...a, [pendingRename.existing.id]: true }))
      flashHighlight(pendingRename.existing.id)
      resetCreate()
    } finally {
      setResolving(false)
    }
  }

  const handleAdd = (listId: string) => {
    onAddToList(listId)
    setAdded((a) => ({ ...a, [listId]: true }))
  }

  const openCreate = () => {
    setPendingRename(null)
    setShowCreate(true)
  }

  return {
    showCreate,
    name,
    setName,
    added,
    pendingRename,
    highlightId,
    renaming,
    failed,
    resolving,
    busy,
    rowRefs,
    confirmYesRef,
    flashHighlight,
    resetCreate,
    handleCreate,
    handleConfirmRename,
    handleDeclineRename,
    handleAdd,
    openCreate,
  }
}
