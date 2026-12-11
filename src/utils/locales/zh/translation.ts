// Chinese UI strings. Keys are namespaced per screen; each namespace
// lives in the sibling file that owns that part of the app, and this module
// merges them so i18n.ts keeps a single translation object per language.
import account from "./account"
import core from "./core"
import library from "./library"
import progress from "./progress"
import social from "./social"
import training from "./training"

export default {
  ...core,
  ...account,
  ...social,
  ...training,
  ...progress,
  ...library,
}
