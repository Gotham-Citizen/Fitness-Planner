// React
import { Suspense } from "react"

// Components
import { AuthTemplate } from "../../components/index"
import { AuthPage, MemeView, MovementDetail } from "./lazyPages"
import { VIEW_RENDERERS, viewKeyFor } from "./viewRenderers/index"
import type { AppViewProps } from "../appViewProps"

export const AppView = (props: AppViewProps) => {
  if (props.showAuthGate) {
    return (
      <Suspense fallback={null}>
        <AuthPage banner={props.banner} authMode={props.authMode} onAuth={props.handleAuth} onBack={props.goHome} />
      </Suspense>
    )
  }

  // The reaction is a page inside the app shell; dismissing it returns to the
  // screen underneath without changing `view`.
  if (props.memeReaction) {
    return (
      <Suspense fallback={null}>
        <AuthTemplate banner={props.banner}>
          <MemeView reaction={props.memeReaction} onDone={props.dismissMeme} />
        </AuthTemplate>
      </Suspense>
    )
  }

  const selected = props.selectedExercise
  if (selected) {
    return (
      <Suspense fallback={null}>
        <AuthTemplate banner={props.banner}>
          <MovementDetail
            exercise={selected}
            onBack={props.handleCloseDetail}
            onSave={props.pkPick
              ? () => props.handleSavePkPick?.(selected)
              : props.pendingAddList
                ? props.handleSaveDirect
                : () => props.setSaveTarget(selected)}
            saveLabel={props.pkPick
              ? props.t("pk.addToList")
              : props.pendingAddList
                ? props.t("movement.saveToListNamed", { name: props.pendingAddList.name })
                : undefined}
            onUpdateExercise={props.handleUpdateExercise}
            onDeleteExercise={props.handleDeleteExercise}
            lang={props.language}
          />
        </AuthTemplate>
      </Suspense>
    )
  }

  const render = VIEW_RENDERERS[viewKeyFor(props)]
  return <Suspense fallback={null}>{render(props)}</Suspense>
}
