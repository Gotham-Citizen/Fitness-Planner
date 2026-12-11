// Components
import type { Setter } from "../hooks/types"
import type { WorkoutExerciseSettings } from "../hooks/useListExercises"
import type { MemeReaction } from "../hooks/useMemeQueue"
import type { useThrowInbox } from "../hooks/useThrowInbox"
import type { useToast } from "../hooks/useToast"
import type { CreateListFromSaveResult, CreateListResult } from "../hooks/useWorkoutLists"

import { CustomExerciseForm, EditWorkoutView, LeavePrompt, SavePanel, ThrowHitOverlay, Toast } from "../components/index"

import type { HierarchyCategory } from "../lib/muscles"

import type { Exercise } from "../types/exercise"
import type { User } from "../types/user"
import type { WorkoutList } from "../types/workout"

type ThrowBatch = ReturnType<typeof useThrowInbox>["throwBatch"]

/** Everything the overlay layer needs to render the app's sheets and prompts. */
export type AppOverlaysArgs = {
  saveTarget: Exercise | null
  setSaveTarget: Setter<Exercise | null>
  workoutLists: WorkoutList[]
  handleAddToList: (listId: string) => Promise<unknown>
  handleCreateListFromSave: (name: string) => Promise<CreateListFromSaveResult>
  handleRenameList: (id: string, newName: string, options?: { checkConflict?: boolean; ignoreId?: string | null }) => Promise<WorkoutList | CreateListResult | null>
  authenticated: boolean
  showCustomForm: boolean
  hierarchy: HierarchyCategory[]
  equipments: string[]
  handleCreateExercise: (fields: Parameters<typeof import("../lib/api/exercises").createExercise>[0]) => Promise<Exercise | null>
  handleCloseCustomForm: () => void
  editingList: WorkoutList | null
  pendingAddList: { id: string; name: string } | null
  handleCloseEditWorkout: () => void
  handleEditAddExercise: (list: WorkoutList) => void
  handleOpenCustomInEdit: (list: WorkoutList | null | undefined) => void
  handleRemoveExercise: (listId: string | number, exerciseId: string | number) => Promise<unknown>
  handleUpdateWorkoutSettings: (
    listId: string,
    exerciseId: string | number,
    settings: WorkoutExerciseSettings,
  ) => Promise<unknown>
  handleReorderExercises: (listId: string, order: string[]) => Promise<unknown>
  handleRemoveList: (id: string) => Promise<unknown>
  user: User | null
  throwBatch: ThrowBatch
  dismissThrow: () => void
  toast: ReturnType<typeof useToast>["toast"]
  leavePromptOpen: boolean
  stay: () => void
  leave: () => void
  leaveReaction: MemeReaction | null
  postFinishGuard: boolean
  hasActiveSession: boolean
}

// Overlay layer above the app shell: save sheet, custom exercise sheet,
// workout editor, throw animation, toast and the leave prompt.
export const AppOverlays = ({
  saveTarget,
  setSaveTarget,
  workoutLists,
  handleAddToList,
  handleCreateListFromSave,
  handleRenameList,
  authenticated,
  showCustomForm,
  hierarchy,
  equipments,
  handleCreateExercise,
  handleCloseCustomForm,
  editingList,
  pendingAddList,
  handleCloseEditWorkout,
  handleEditAddExercise,
  handleOpenCustomInEdit,
  handleRemoveExercise,
  handleUpdateWorkoutSettings,
  handleReorderExercises,
  handleRemoveList,
  user,
  throwBatch,
  dismissThrow,
  toast,
  leavePromptOpen,
  stay,
  leave,
  leaveReaction,
  postFinishGuard,
  hasActiveSession,
}: AppOverlaysArgs) => (
  <>
    {saveTarget && authenticated && (
      <SavePanel
        exercise={saveTarget}
        workoutLists={workoutLists}
        onAddToList={handleAddToList}
        onCreateList={handleCreateListFromSave}
        onRenameList={handleRenameList}
        onClose={() => setSaveTarget(null)}
      />
    )}
    {showCustomForm && authenticated && (
      <CustomExerciseForm
        hierarchy={hierarchy}
        equipments={equipments}
        onCreate={handleCreateExercise}
        onClose={handleCloseCustomForm}
      />
    )}
    {editingList && !pendingAddList && (
      <EditWorkoutView
        list={editingList}
        onClose={handleCloseEditWorkout}
        onAddExercise={handleEditAddExercise}
        onCreateCustom={handleOpenCustomInEdit}
        onRemoveExercise={handleRemoveExercise}
        onUpdateSettings={handleUpdateWorkoutSettings}
        onReorderExercises={handleReorderExercises}
        onRenameList={handleRenameList}
        onRemoveList={handleRemoveList}
        effortScale={user?.effortScale || "rir"}
      />
    )}
    {throwBatch && authenticated ? (
      <ThrowHitOverlay
        key={throwBatch.itemIds.join("|")}
        batch={throwBatch}
        onDone={dismissThrow}
      />
    ) : null}
    <Toast toast={toast} />
    <LeavePrompt
      open={leavePromptOpen}
      onStay={stay}
      onLeave={leave}
      reaction={leaveReaction}
      postFinish={postFinishGuard && !hasActiveSession}
      addFlow={Boolean(pendingAddList)}
    />
  </>
)
