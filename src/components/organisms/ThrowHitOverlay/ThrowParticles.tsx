// React
import { useMemo } from "react"

import { DRIP_MS } from "./throwEffects"

// Utils
import { applyCssStyle, type BurstSpec } from "../../../utils/index"
// Types

/** One placed burst: the shared spec plus its stagger delay. */
export type ThrowParticlesProps = { spec: BurstSpec; delay: number }

export const ThrowParticles = ({ spec, delay }: ThrowParticlesProps) => {
  const leaf = spec.kind === "cabbage"
  const petals = useMemo(
    () => spec.petals || [],
    [spec.petals],
  )

  return (
    <span className="throw-particles" aria-hidden="true">
      {petals.map((particle) => (
        <span
          key={particle.key}
          className={`throw-particle${leaf ? " throw-particle-leaf" : ""}`}
          ref={(el) => applyCssStyle(el, {
            left: `${spec.x}px`,
            top: `${spec.y}px`,
            width: `${particle.size}px`,
            height: `${leaf ? particle.size : particle.size * 1.3}px`,
            borderRadius: leaf ? "70% 0 70% 0" : "60% 0 60% 0",
            backgroundColor: particle.color,
            animationDelay: `${delay}ms`,
            animationDuration: `${particle.duration}ms`,
            "--dx": `${particle.dx}px`,
            "--dy": `${particle.dy}px`,
            "--drift": `${particle.drift}px`,
            "--fall": `${particle.fall}px`,
            "--rot": `${particle.rotation}deg`,
            "--half-rot": `${particle.halfRotation}deg`,
          })}
        />
      ))}
    </span>
  )
}

export const ThrowSplat = ({ spec, delay }: ThrowParticlesProps) => {
  if (spec.kind !== "egg" && spec.kind !== "tomato") return null

  const { egg, tomato } = spec

  if (spec.kind === "egg") {
    // Every egg spec carries its splat; a missing one has nothing to draw.
    if (!egg) return null
    const { radius, path, drips, yolk } = egg
    return (
      <span
        className="throw-splat"
        ref={(el) => applyCssStyle(el, {
          left: `${spec.x}px`,
          top: `${spec.y}px`,
          animationDelay: `${delay}ms`,
          "--rot": `${spec.rotation}deg`,
        })}
        aria-hidden="true"
      >
        <span className="throw-egg-white-wrap">
          <svg
            width={radius * 3}
            height={radius * 3}
            viewBox={`${-radius * 1.5} ${-radius * 1.5} ${radius * 3} ${radius * 3}`}
            className="throw-egg-white"
          >
            <path d={path} fill="#fffaf0" />
          </svg>
          {drips.map((drip) => (
            <span
              key={drip.key}
              className="throw-drip throw-drip-egg"
              ref={(el) => applyCssStyle(el, {
                left: `${spec.s * drip.offset - drip.width / 2}px`,
                top: `${spec.s * 0.3}px`,
                width: `${drip.width}px`,
                height: `${drip.length}px`,
                borderBottomLeftRadius: `${drip.width / 2}px`,
                borderBottomRightRadius: `${drip.width / 2}px`,
                "--drip-height": `${drip.length}px`,
                animationDelay: `${delay + drip.delay}ms`,
                animationDuration: `${drip.duration}ms`,
              })}
            />
          ))}
        </span>
        <span
          className="throw-yolk"
          ref={(el) => applyCssStyle(el, {
            left: `${yolk.left}px`,
            top: `${yolk.top}px`,
            width: `${yolk.size}px`,
            height: `${yolk.size}px`,
            animationDelay: `${delay}ms`,
            "--yolk-fall": `${yolk.fall}px`,
          })}
        >
          <span className="throw-yolk-highlight" />
        </span>
      </span>
    )
  }

  if (!tomato) return null

  return (
    <span
      className="throw-splat"
      ref={(el) => applyCssStyle(el, {
        left: `${spec.x}px`,
        top: `${spec.y}px`,
        animationDelay: `${delay}ms`,
        "--rot": `${spec.rotation}deg`,
      })}
      aria-hidden="true"
    >
      <span className="throw-tomato-blobs">
        {tomato.blobs.map((blob) => (
          <span
            key={blob.key}
            className="throw-tomato-blob"
            ref={(el) => applyCssStyle(el, {
              width: `${blob.width}px`,
              height: `${blob.height}px`,
              left: `${blob.left}px`,
              top: `${blob.top}px`,
              backgroundColor: blob.color,
            })}
          />
        ))}
      </span>
      <span
        className="throw-drip throw-drip-tomato"
        ref={(el) => applyCssStyle(el, {
          left: "-6px",
          top: `${spec.s * 0.3}px`,
          width: "12px",
          height: `${tomato.drip.height}px`,
          "--drip-height": `${tomato.drip.height}px`,
          animationDelay: `${delay}ms`,
          animationDuration: `${tomato.drip.duration || DRIP_MS}ms`,
        })}
      />
      <svg
        className="throw-tomato-stem"
        width={tomato.stem.size}
        height={tomato.stem.size}
        viewBox="-50 -50 100 100"
        ref={(el) => applyCssStyle(el, {
          left: `${tomato.stem.left}px`,
          top: `${tomato.stem.top}px`,
          "--stem-rot": `${tomato.stem.rotate}deg`,
        })}
      >
        <path d={tomato.stem.path} fill="#4caf50" stroke="#2e7d32" strokeWidth="3" strokeLinejoin="round" />
        <circle r="8" fill="#2e7d32" />
      </svg>
    </span>
  )
}
