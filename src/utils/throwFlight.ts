// Sender-side throw effects. The projectile flies from the tapped button to the
// real friend avatar; the hit stays attached to that avatar. The burst itself
// comes from the shared spec so the receiver sees the same shapes at a larger
// size.
//
// Types
import type { BurstSpec } from "./throwBurst"
import { buildBurstSpec, POP_MS } from "./throwBurst"

// Utils
import { THROW_ITEMS } from "../lib/index"

const reduceMotion = (): boolean => typeof window !== "undefined"
  && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)

const element = (css: string, parent: HTMLElement): HTMLDivElement => {
  const node = document.createElement("div")
  node.style.cssText = `position:absolute;${css}`
  parent.appendChild(node)
  return node
}

const svgElement = (tag: string, parent: Element): SVGElement => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag)
  parent.appendChild(node)
  return node
}

const petals = (group: HTMLElement, spec: BurstSpec): void => {
  if (!spec.petals) return
  const leaf = spec.kind === "cabbage"
  spec.petals.forEach((particle) => {
    const piece = element(
      `left:${spec.x}px;top:${spec.y}px;width:${particle.size}px;`
      + `height:${leaf ? particle.size : particle.size * 1.3}px;`
      + `border-radius:${leaf ? "70% 0 70% 0" : "60% 0 60% 0"};`
      + `background:${particle.color};opacity:0`,
      group,
    )
    piece.animate?.([
      { transform: "translate(0,0) rotate(0deg) scale(.3)", opacity: 1 },
      {
        transform: `translate(${particle.dx}px,${particle.dy}px) rotate(${particle.halfRotation}deg) scale(1)`,
        opacity: 1,
        offset: 0.18,
      },
      {
        transform: `translate(${particle.dx + particle.drift}px,${particle.dy + particle.fall}px)`
          + ` rotate(${particle.rotation}deg) scale(.9)`,
        opacity: 0,
      },
    ], { duration: particle.duration, easing: "ease-out", fill: "forwards" })
  })
}

const eggSplat = (wrapper: HTMLElement, spec: BurstSpec): void => {
  if (!spec.egg) return
  const { radius, path, drips, yolk } = spec.egg
  const white = element(
    "left:0;top:0;width:0;height:0;filter:drop-shadow(0 0 3px rgba(255,214,120,.9))",
    wrapper,
  )
  const svg = svgElement("svg", white)
  svg.setAttribute("width", String(radius * 3))
  svg.setAttribute("height", String(radius * 3))
  svg.setAttribute("viewBox", `${-radius * 1.5} ${-radius * 1.5} ${radius * 3} ${radius * 3}`)
  svg.style.cssText = `position:absolute;left:${-radius * 1.5}px;top:${-radius * 1.5}px;`
    + `overflow:visible;transform:rotate(${spec.rotation}deg)`
  const whitePath = svgElement("path", svg)
  whitePath.setAttribute("d", path)
  whitePath.setAttribute("fill", "#fffaf0")

  drips.forEach((drip) => {
    const node = element(
      `width:${drip.width}px;height:6px;left:${spec.s * drip.offset - drip.width / 2}px;`
      + `top:${spec.s * 0.3}px;border-radius:${drip.width / 2}px;background:#fffaf0`,
      white,
    )
    node.animate?.([{ height: "6px" }, { height: `${drip.length}px` }], {
      duration: drip.duration,
      delay: drip.delay,
      easing: "ease-in",
      fill: "both",
    })
  })

  const yolkNode = element(
    `width:${yolk.size}px;height:${yolk.size}px;left:${yolk.left}px;top:${yolk.top}px;`
    + "border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffd54a,#f5a300 55%,#d98200);"
    + `box-shadow:0 2px ${spec.s * 0.05}px rgba(120,60,0,.55)`,
    wrapper,
  )
  element(
    "width:11%;height:7%;left:18%;top:18%;border-radius:50%;background:rgba(255,255,255,.75)",
    yolkNode,
  )
  yolkNode.animate?.([{ transform: "translateY(0)" }, { transform: `translateY(${yolk.fall}px)` }], {
    duration: 4200, easing: "ease-in-out", fill: "forwards",
  })
}

const tomatoSplat = (wrapper: HTMLElement, spec: BurstSpec): void => {
  if (!spec.tomato) return
  const group = element(`left:0;top:0;width:0;height:0;transform:rotate(${spec.rotation}deg)`, wrapper)
  spec.tomato.blobs.forEach((blob) => {
    element(
      `width:${blob.width}px;height:${blob.height}px;left:${blob.left}px;top:${blob.top}px;`
      + `border-radius:50%;background:${blob.color}`,
      group,
    )
  })
  const drip = element(
    `width:12px;height:6px;left:-6px;top:${spec.s * 0.3}px;border-radius:6px;background:#d93a2b`,
    wrapper,
  )
  drip.animate?.([{ height: "6px" }, { height: `${spec.tomato.drip.height}px` }], {
    duration: spec.tomato.drip.duration, easing: "ease-in", fill: "forwards",
  })

  const { stem } = spec.tomato
  const stemNode = svgElement("svg", wrapper)
  stemNode.setAttribute("width", String(stem.size))
  stemNode.setAttribute("height", String(stem.size))
  stemNode.setAttribute("viewBox", "-50 -50 100 100")
  stemNode.style.cssText = `position:absolute;left:${stem.left}px;top:${stem.top}px;`
    + `overflow:visible;transform:rotate(${stem.rotate}deg)`
  const star = svgElement("path", stemNode)
  star.setAttribute("d", stem.path)
  star.setAttribute("fill", "#4caf50")
  star.setAttribute("stroke", "#2e7d32")
  star.setAttribute("stroke-width", "3")
  star.setAttribute("stroke-linejoin", "round")
  const centre = svgElement("circle", stemNode)
  centre.setAttribute("r", "8")
  centre.setAttribute("fill", "#2e7d32")
}

const splat = (group: HTMLElement, spec: BurstSpec): void => {
  const wrapper = element(`left:${spec.x}px;top:${spec.y}px;width:0;height:0`, group)
  if (spec.kind === "egg") eggSplat(wrapper, spec)
  else tomatoSplat(wrapper, spec)
  wrapper.animate?.([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
    duration: POP_MS, easing: "cubic-bezier(.2,1.6,.4,1)", fill: "forwards",
  })
}

/** Keeps at most four hits on one avatar, each fading after 6.5s. */
export type StickToAvatarArgs = {
  avatarEl: HTMLElement | null | undefined
  type?: string
  index?: number | null
}

export const stickToAvatar = ({ avatarEl, type = "egg", index = null }: StickToAvatarArgs): void => {
  if (!avatarEl || typeof window === "undefined") return
  if (window.getComputedStyle(avatarEl).position === "static") avatarEl.style.position = "relative"
  const group = element("inset:0;pointer-events:none", avatarEl)
  group.className = "throw-stick"
  const existing = avatarEl.querySelectorAll(":scope > .throw-stick")
  if (existing.length > 4) existing[0].remove()

  const size = avatarEl.offsetWidth || 48
  const seed = index == null ? Math.floor(Math.random() * 1000) : index
  const spec = buildBurstSpec({ item: type, index: seed, count: 1, width: size, height: size })
  if (spec.petals) petals(group, spec)
  else splat(group, spec)

  if (!reduceMotion()) {
    avatarEl.animate?.([
      { transform: "scale(1) rotate(0)" },
      { transform: "scale(1.2) rotate(-8deg)" },
      { transform: "scale(.95) rotate(5deg)" },
      { transform: "scale(1) rotate(0)" },
    ], { duration: 300 })
  }
  setTimeout(() => {
    const fade = group.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 1000, fill: "forwards" })
    if (fade?.finished?.then) fade.finished.then(() => group.remove()).catch(() => group.remove())
    else group.remove()
  }, 6500)
}

/** Flies one emoji from the tapped button to the avatar, then calls onHit. */
export type FlyThrowArgs = {
  fromEl?: HTMLElement | null
  toEl: HTMLElement | null | undefined
  type?: string
  onHit?: (target?: HTMLElement | null) => void
  onDone?: () => void
}

export const flyThrow = ({ fromEl, toEl, type = "egg", onHit, onDone }: FlyThrowArgs): void => {
  if (!toEl || typeof window === "undefined" || reduceMotion()) {
    onHit?.(toEl)
    onDone?.()
    return
  }
  const catalogue = THROW_ITEMS as Record<string, { emoji?: string }>
  const cfg = catalogue[type] || catalogue.egg
  const fromRect = fromEl?.getBoundingClientRect?.()
  const toRect = toEl.getBoundingClientRect()
  if (!fromRect) {
    onHit?.(toEl)
    onDone?.()
    return
  }
  const start = { x: fromRect.left + fromRect.width / 2, y: fromRect.top + fromRect.height / 2 }
  const end = { x: toRect.left + toRect.width / 2, y: toRect.top + toRect.height / 2 }
  const control = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 90 }
  const point = (u: number): [number, number] => {
    const a = (1 - u) * (1 - u)
    const b = 2 * u * (1 - u)
    const c = u * u
    return [a * start.x + b * control.x + c * end.x - 16, a * start.y + b * control.y + c * end.y - 16]
  }
  const projectile = document.createElement("span")
  projectile.textContent = cfg.emoji ?? ""
  projectile.style.cssText = "position:fixed;left:0;top:0;font-size:32px;line-height:1;z-index:9999;pointer-events:none;will-change:transform"
  document.body.appendChild(projectile)
  const frames = [0, 0.25, 0.5, 0.75, 1].map((u) => {
    const [x, y] = point(u)
    return {
      transform: `translate(${x}px,${y}px) rotate(${u * 720}deg) scale(${0.8 + Math.sin(u * Math.PI) * 0.5})`,
      offset: u,
    }
  })
  const finish = () => {
    projectile.remove()
    onHit?.(toEl)
    onDone?.()
  }
  const animation = projectile.animate?.(frames, {
    duration: 700, easing: "cubic-bezier(.3,.1,.6,1)", fill: "forwards",
  })
  if (animation?.finished?.then) animation.finished.then(finish).catch(finish)
  else setTimeout(finish, 700)
}
