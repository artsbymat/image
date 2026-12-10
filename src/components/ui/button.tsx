import type { ComponentProps } from 'react'

export function Button({
  type = 'button',
  className,
  ...props
}: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      data-slot="button"
      className={[
        'inline-flex min-h-11 items-center justify-center rounded-base border-2 border-border bg-main px-4 font-semibold text-main-foreground shadow-shadow',
        'focus-visible:outline-2 focus-visible:outline-offset-4 active:translate-x-1 active:translate-y-1 active:shadow-none disabled:pointer-events-none disabled:opacity-50',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  )
}
