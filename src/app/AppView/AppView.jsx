// Components
import { AuthTemplate, MemeView, MovementDetail } from "../../components/index.js"
import { VIEW_RENDERERS, viewKeyFor } from "./viewRenderers/index.js"
import { AuthPage } from "../AuthPage/AuthPage.jsx"

export const AppView = (props) => {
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

  if (props.selectedExercise) {
    return (
      <AuthTemplate banner={props.banner}>
        <MovementDetail
          exercise={props.selectedExercise}
          onBack={props.handleCloseDetail}
          onSave={props.pendingAddList
            ? props.handleSaveDirect
            : props.pkPick
              ? () => props.handleCardSave?.(props.selectedExercise)
              : () => props.setSaveTarget(props.selectedExercise)}
          saveLabel={props.pendingAddList
            ? props.t("movement.saveToListNamed", { name: props.pendingAddList.name })
            : props.pkPick
              ? props.t("pk.addToList")
              : undefined}
          onUpdateExercise={props.handleUpdateExercise}
          onDeleteExercise={props.handleDeleteExercise}
        />
      </AuthTemplate>
    )
  }

  const render = VIEW_RENDERERS[viewKeyFor(props)]
  return render(props)
}
