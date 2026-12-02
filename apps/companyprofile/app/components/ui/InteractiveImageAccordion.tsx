'use client'

import { useState } from 'react'
import { cn } from '@/app/lib/utils'
import { resolveImageSrc, FALLBACK_IMAGES, handleImageFallback } from '@/app/lib/image-file'

export interface AccordionItemData {
  id: string
  title: string
  description?: string
  features?: string[]
  image?: string
}

interface InteractiveImageAccordionProps {
  items: AccordionItemData[]
  className?: string
  defaultActiveIndex?: number
}

export default function InteractiveImageAccordion({
  items,
  className,
  defaultActiveIndex,
}: InteractiveImageAccordionProps) {
  const [activeIndex, setActiveIndex] = useState(
    defaultActiveIndex ?? (items.length > 0 ? Math.floor(items.length / 2) : -1),
  )

  if (items.length === 0) return null

  const active = items[Math.min(Math.max(activeIndex, 0), items.length - 1)]

  return (
    <div className={cn('w-full', className)}>
      {/* Mobile (< md): Vertical expandable cards so nothing overflows or clips */}
      <div className="flex flex-col gap-3 md:hidden">
        {items.map((item, index) => {
          const isActive = index === activeIndex
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.title}
              aria-pressed={isActive}
              onClick={() => setActiveIndex(index)}
              className={cn(
                'relative w-full text-left rounded-2xl overflow-hidden bg-[var(--bg-secondary)] transition-all duration-500 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                isActive ? 'h-[240px] sm:h-[280px] shadow-md' : 'h-[72px]',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveImageSrc(item.image) || FALLBACK_IMAGES.facility}
                alt={item.title}
                className="pointer-events-none select-none object-cover w-full h-full"
                draggable={false}
                onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.facility)}
              />
              <div className={cn('absolute inset-0 transition-colors', isActive ? 'bg-gradient-to-t from-black/75 via-black/25 to-transparent' : 'bg-black/55')} />
              <span className="absolute bottom-4 left-4 right-4 text-white font-[var(--font-heading)] text-base font-semibold truncate">
                {item.title}
              </span>
            </button>
          )
        })}
      </div>

      {/* Tablet & Desktop (md+): Horizontal interactive accordion without left-scroll clipping */}
      <div className="hidden md:block overflow-x-auto pb-6 px-1 no-scrollbar">
        <div className="mx-auto flex w-max min-w-full flex-row items-stretch justify-center gap-3 sm:gap-4">
          {items.map((item, index) => {
            const isActive = index === activeIndex
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                aria-label={item.title}
                aria-pressed={isActive}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setActiveIndex(index)
                  }
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  'relative h-[430px] rounded-2xl overflow-hidden cursor-pointer flex-none bg-[var(--bg-secondary)]',
                  'transition-all duration-700 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
                  isActive ? 'w-[320px]' : 'w-[70px]',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageSrc(item.image) || FALLBACK_IMAGES.facility}
                  alt={item.title}
                  className="pointer-events-none select-none object-cover w-full h-full"
                  draggable={false}
                  onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.facility)}
                />
                <div className="absolute inset-0 bg-black/40" />

                <span
                  className={cn(
                    'absolute text-white font-semibold whitespace-nowrap transition-all duration-300 ease-in-out',
                    'font-[var(--font-heading)] text-lg',
                    isActive
                      ? 'bottom-5 left-1/2 -translate-x-1/2 rotate-0'
                      : 'bottom-24 left-1/2 -translate-x-1/2 rotate-90 origin-center',
                  )}
                >
                  {item.title}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div key={active.id} className="animate-fade-up-in mt-6 text-center max-w-3xl mx-auto px-2">
        <h3 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[var(--text)]">
          {active.title}
        </h3>
        {active.description && (
          <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
            {active.description}
          </p>
        )}
        {active.features && active.features.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {active.features.map((feature, i) => (
              <span
                key={i}
                className="text-[10px] sm:text-xs px-3 py-1 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)] font-medium"
              >
                {feature}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
