import { WorkoutSessionView } from "../../components/organisms/index.js"
import { PlannerTemplate } from "../../components/templates/index.js"

export const SessionPage = ({ banner, pageTitle, list, session, effortScale, timerSound, timerVibrate, timerFlash, defaultWeightUnit, invalidSetIds, onLogSet, onUpdateSet, onDeleteSet, onFinish, onBack }) => (
  <PlannerTemplate
    banner={banner}
    pageTitle={pageTitle}
    main={
      <WorkoutSessionView
        list={list}
        session={session}
        effortScale={effortScale}
        timerSound={timerSound}
        timerVibrate={timerVibrate}
        timerFlash={timerFlash}
        defaultWeightUnit={defaultWeightUnit}
        invalidSetIds={invalidSetIds}
        onLogSet={onLogSet}
        onUpdateSet={onUpdateSet}
        onDeleteSet={onDeleteSet}
        onFinish={onFinish}
        onBack={onBack}
      />
    }
  />
)