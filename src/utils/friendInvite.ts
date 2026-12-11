// Constants
const FRIEND_CODE_PATTERN = /^fp-[a-z0-9]+$/i
const CODE_PARAM_NAMES = ["friendCode", "friend_code", "code"]
const MAX_IMAGE_DIMENSION = 1600

/** The jsQR decoder signature this module calls. */
export type JsQrFn = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: "attemptBoth" | "dontInvert" | "onlyInvert" | "invertFirst" },
) => { data?: string } | null

const asFriendCode = (value: unknown): string | null => {
  if (typeof value !== "string") return null
  let code = value.trim()
  try {
    if (code.includes("%")) code = decodeURIComponent(code)
  } catch {
    // A malformed escape sequence still gets checked as-is below.
  }
  return FRIEND_CODE_PATTERN.test(code) ? code.toLowerCase() : null
}

const findCodeInParams = (params: URLSearchParams): string | null => {
  for (const name of CODE_PARAM_NAMES) {
    const code = asFriendCode(params.get(name))
    if (code) return code
  }
  return null
}

const findCodeInText = (text?: string | null): string | null => {
  if (!text) return null
  const direct = findCodeInParams(new URLSearchParams(text))
  if (direct) return direct
  try {
    const url = new URL(text)
    const fromSearch = findCodeInParams(new URLSearchParams(url.search))
    if (fromSearch) return fromSearch
    const hash = url.hash.slice(1)
    const queryStart = hash.indexOf("?")
    return findCodeInParams(new URLSearchParams(queryStart >= 0 ? hash.slice(queryStart + 1) : hash))
  } catch {
    return null
  }
}

/**
 * Extracts an invite code from a raw code, an app URL (?friendCode=…), or a
 * hash-route URL. Shared by the camera scanner and the photo picker so both
 * entry points accept exactly the same QR payloads.
 */
export const parseFriendCode = (data: unknown): string | null => {
  const raw = typeof data === "string" ? data.trim() : ""
  if (!raw) return null

  const direct = asFriendCode(raw)
  if (direct) return direct

  let decoded: string | null = null
  try {
    if (raw.includes("%")) decoded = decodeURIComponent(raw)
  } catch {
    // Malformed escapes are ignored; the raw string is still checked.
  }
  return findCodeInText(raw) || findCodeInText(decoded)
}

export const loadQrDecoder = async (): Promise<JsQrFn> => {
  const module = await import("jsqr")
  return module.default
}

/** Decodes one frame/ImageData. `detected` distinguishes a foreign QR code
 *  from a frame with no QR code at all, so callers can show a precise error. */
export type ScanResult =
  /** No QR code in the frame at all (or the image could not be read). */
  | { detected: false; code: null }
  /** A QR code was decoded; `code` is null when it is not one of our invites. */
  | { detected: true; code: string | null }

export const decodeFriendCode = (imageData: ImageData, jsQR: JsQrFn): ScanResult => {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: "attemptBoth",
  })
  if (!result?.data) return { detected: false, code: null }
  return { detected: true, code: parseFriendCode(result.data) }
}

const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const image = new Image()
  image.onload = () => resolve(image)
  image.onerror = () => reject(new Error("Image could not be decoded"))
  image.src = src
})

/** Reads a picked photo, downscales large images, and decodes its QR code. */
export const decodeFriendCodeFromImage = async (file?: Blob | null): Promise<ScanResult> => {
  if (!file) return { detected: false, code: null }
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!width || !height) throw new Error("Image has no dimensions")
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(width, height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) throw new Error("Canvas context unavailable")
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
    const jsQR = await loadQrDecoder()
    return decodeFriendCode(imageData, jsQR)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
