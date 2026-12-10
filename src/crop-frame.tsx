import { useRef, useState, type PointerEvent } from 'react'
import type { Settings } from './engine'

type Area = Pick<Settings, 'x' | 'y' | 'cw' | 'ch'>
const corners = ['nw', 'ne', 'sw', 'se'] as const
type Handle = (typeof corners)[number] | 'move'
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n))

export function CropFrame({
  src,
  name,
  area,
  disabled,
  onChange,
}: {
  src: string
  name: string
  area: Area
  disabled: boolean
  onChange: (area: Area) => void
}) {
  const [draft, setDraft] = useState<Area>()
  const drag = useRef<{
    id: number
    handle: Handle
    x: number
    y: number
    width: number
    height: number
    start: Area
  } | null>(null)
  const x = clamp(area.x, 0, 99)
  const y = clamp(area.y, 0, 99)
  const frame = draft ?? {
    x,
    y,
    cw: clamp(area.cw, 1, 100 - x),
    ch: clamp(area.ch, 1, 100 - y),
  }

  function calculate(event: PointerEvent): Area | undefined {
    const current = drag.current
    if (!current || event.pointerId !== current.id) return
    const { start, handle } = current
    const dx = ((event.clientX - current.x) / current.width) * 100
    const dy = ((event.clientY - current.y) / current.height) * 100
    if (handle === 'move') {
      return {
        ...start,
        x: clamp(start.x + dx, 0, 100 - start.cw),
        y: clamp(start.y + dy, 0, 100 - start.ch),
      }
    }
    const right = start.x + start.cw
    const bottom = start.y + start.ch
    const minWidth = Math.min(start.cw, Math.max(1, 1600 / current.width))
    const minHeight = Math.min(start.ch, Math.max(1, 1600 / current.height))
    const left = handle.endsWith('w')
      ? clamp(start.x + dx, 0, right - minWidth)
      : start.x
    const top = handle.startsWith('n')
      ? clamp(start.y + dy, 0, bottom - minHeight)
      : start.y
    return {
      x: left,
      y: top,
      cw:
        (handle.endsWith('e')
          ? clamp(right + dx, left + minWidth, 100)
          : right) - left,
      ch:
        (handle.startsWith('s')
          ? clamp(bottom + dy, top + minHeight, 100)
          : bottom) - top,
    }
  }

  return (
    <div
      className="picture crop-picture"
      onPointerDown={(event) => {
        if (disabled || drag.current || event.button !== 0) return
        const handle = (event.target as HTMLElement).dataset.handle as
          Handle | undefined
        if (!handle) return
        const { width, height } = event.currentTarget.getBoundingClientRect()
        if (!width || !height) return
        drag.current = {
          id: event.pointerId,
          handle,
          x: event.clientX,
          y: event.clientY,
          width,
          height,
          start: frame,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const next = calculate(event)
        if (next) setDraft(next)
      }}
      onPointerUp={(event) => {
        const next = calculate(event)
        if (!next) return
        const { x, y } = drag.current!
        drag.current = null
        setDraft(undefined)
        if (!disabled && (event.clientX !== x || event.clientY !== y))
          onChange(next)
      }}
      onLostPointerCapture={() => {
        drag.current = null
        setDraft(undefined)
      }}
    >
      <img src={src} alt={name} draggable={false} />
      <div
        className="selection"
        aria-hidden="true"
        data-handle="move"
        style={{
          left: frame.x + '%',
          top: frame.y + '%',
          width: frame.cw + '%',
          height: frame.ch + '%',
        }}
      >
        {corners.map((corner) => (
          <span
            key={corner}
            className={`crop-handle crop-${corner}`}
            data-handle={corner}
          />
        ))}
      </div>
    </div>
  )
}
