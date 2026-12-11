// Meme-mode catalog and reaction builders.
// Media lives in public/memes; every path goes through mediaUrl() so the app
// works from a non-root Vite base URL too.

import { mediaUrl } from "./muscles"

import { MEME_MODES, normalizeMemeMode } from "../../shared/normalize"

export { MEME_MODES, normalizeMemeMode }

export const INACTIVITY_DAYS = 5

const paths = (...names: string[]): string[] => names.map((name) => mediaUrl(`memes/${name}`))
const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]

const ASSETS: Record<string, Record<string, string[]>> = {
  cats: {
    celebrate: paths(
      "cats/ba.gif",
      "cats/bouncing.gif",
      "cats/cat-banana.gif",
      "cats/cat-ear.gif",
      "cats/cat-highfive.gif",
      "cats/cat-stand.png",
      "cats/crunchy-cat.gif",
      "cats/cute-hat.mp4",
      "cats/dan-dan.gif",
      "cats/good-job-cat-1.webp",
      "cats/happy-cat.mp4",
      "cats/happy.gif",
      "cats/high-five-cat-five.gif",
      "cats/oiiai.gif",
      "cats/orange-cat-smiling.gif",
    ),
    shock: paths("cats/shock/cat-shock-1.mp4", "cats/shock/cat-shock-2.mp4"),
    sideEye: paths("cats/side-eye/cat-side-eye-2.gif", "cats/side-eye/side-eye-1.gif"),
    annoyed: paths("cats/annoyed/mad-cat-1.jpg", "cats/annoyed/mad-cat-2.gif", "cats/annoyed/mad-cat.jpg"),
    sad: paths("cats/sad/sad-cat-1.gif", "cats/sad/sad-cat-2.jpg", "cats/sad/sad-cat.jpg"),
  },
  dogs: {
    celebrate: paths(
      "dogs/dog-flower-1.gif",
      "dogs/dog-flower-2.gif",
      "dogs/dog-laughing-shaking-head.gif",
      "dogs/dog-peace.gif",
      "dogs/dog-smile.gif",
      "dogs/dog-wagging.gif",
      "dogs/grinch-face-1.gif",
      "dogs/happy-dog-1.jpg",
      "dogs/happy-dog-1.mp4",
      "dogs/happy-dog-2.gif",
      "dogs/happy-dog-2.jpg",
      "dogs/happy-dog-3.gif",
      "dogs/slmily-dog.gif",
    ),
    shock: paths("dogs/shock/shock-1.gif", "dogs/shock/shock-2.gif"),
    sideEye: paths("dogs/side-eye/dog-side-eye-1.webp", "dogs/side-eye/side-eye-1.mp4"),
    annoyed: paths("dogs/annoyed/angry-dog.png", "dogs/annoyed/dog-annoyed-1.gif", "dogs/annoyed/dog-bite.jpeg"),
    sad: paths("dogs/sad-dog/sad-dog-1.jpg", "dogs/sad-dog/sad-dog-2.jpg"),
  },
}

const FINISH_CAPTIONS = ["meme.finishOne", "meme.finishTwo", "meme.finishThree"]

let reactionSeq = 0
const nextReactionId = () => `meme-${Date.now()}-${reactionSeq += 1}`

// 'both' picks one species per reaction, rather than showing both at once.
const speciesFor = (mode: string): string => {
  const normalized = normalizeMemeMode(mode ?? "")
  if (normalized === "dog") return "dogs"
  if (normalized === "both") return pick(["cats", "dogs"])
  return "cats"
}

const build = (
  mode: string,
  mood: string,
  captionKey: string,
  captionParams: Record<string, unknown> | null,
  titleKey?: string,
) => {
  if (normalizeMemeMode(mode ?? "") === "off") return null
  const species = speciesFor(mode)
  return {
    id: nextReactionId(),
    mood,
    species,
    media: pick(ASSETS[species][mood]),
    captionKey,
    captionParams: captionParams || {},
    titleKey: titleKey || "meme.title",
  }
}

export const buildFinishReaction = (mode?: string | null) =>
  build(mode ?? "", "celebrate", pick(FINISH_CAPTIONS), null, "meme.finishTitle")

export const buildRankUpReaction = (mode?: string | null, from?: string | null, to?: string | null) => {
  if (normalizeMemeMode(mode ?? "") === "off") return null
  const shocked = Math.random() < 0.5
  return shocked
    ? build(mode ?? "", "shock", "meme.shock", { from, to }, "meme.rankUpTitle")
    : build(mode ?? "", "sideEye", "meme.notBad", { from, to }, "meme.rankUpTitle")
}

export const buildQuitReaction = (mode?: string | null) => {
  if (normalizeMemeMode(mode ?? "") === "off") return null
  const sad = Math.random() < 0.5
  return sad
    ? build(mode ?? "", "sad", "meme.quitSad", null, "meme.quitTitle")
    : build(mode ?? "", "sideEye", "meme.quitSideEye", null, "meme.quitTitle")
}

export const buildInactiveReaction = (mode?: string | null) => {
  // Meme mode off still gets a nudge — just text, without a meme asset.
  if (normalizeMemeMode(mode ?? "") === "off") {
    return {
      id: nextReactionId(),
      media: null,
      captionKey: "meme.inactiveFormal",
      captionParams: {},
      titleKey: "meme.inactiveFormalTitle",
    }
  }
  const sad = Math.random() < 0.5
  return sad
    ? build(mode ?? "", "sad", "meme.inactiveSad", null, "meme.inactiveTitle")
    : build(mode ?? "", "annoyed", "meme.inactiveAnnoyed", null, "meme.inactiveTitle")
}

