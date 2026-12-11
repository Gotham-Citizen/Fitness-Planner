// Components
import { AuthTemplate, MemeView, MovementDetail } from "../../components/index"
import { VIEW_RENDERERS, viewKeyFor } from "./viewRenderers/index"
import type { AppViewProps } from "../appViewProps"
import { AuthPage } from "../AuthPage/AuthPage"

export const AppView = (props: AppViewProps) => {
  if (props.showAuthGate) {
    return <AuthPage banner={props.banner} authMode={props.authMode} onAuth={props.handleAuth} onBack={props.goHome} />
  }

  // The reaction is a page inside the app shell; dismissing it returns to the
  // screen underneath without changing `view`.
  if (props.memeReaction) {
    return (
      <AuthTemplate banner={props.banner}>
        <MemeView reaction={props.memeReaction} onDone={props.dismissMeme} />
      </AuthTemplate>
    )
  }

  const selected = props.selectedExercise
  if (selected) {
    return (
      <AuthTemplate banner={props.banner}>
        <MovementDetail
          exercise={selected}
          onBack={props.handleCloseDetail}
          onSave={props.pendingAddList
            ? props.handleSaveDirect
            : props.pkPick
              ? () => props.handleCardSave?.(selected)
              : () => props.setSaveTarget(selected)}
          saveLabel={props.pendingAddList
            ? props.t("movement.saveToListNamed", { name: props.pendingAddList.name })
            : props.pkPick
              ? props.t("pk.addToList")
              : undefined}
          onUpdateExercise={props.handleUpdateExercise}
          onDeleteExercise={props.handleDeleteExercise}
          lang={props.language}
        />
      </AuthTemplate>
    )
  }

  const render = VIEW_RENDERERS[viewKeyFor(props)]
  return render(props)
}
