'use client'

import { useEffect, useRef, useState } from 'react'

export interface LoaderScreenProps {
  logoUrl?: string
}

export function LoaderScreen({ logoUrl: propLogoUrl }: LoaderScreenProps) {
  const [visible, setVisible] = useState(true)
  const [logoUrl, setLogoUrl] = useState(propLogoUrl || '')
  const textRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const ring1Ref = useRef<HTMLDivElement>(null)
  const ring2Ref = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const subtitleRef = useRef<HTMLDivElement>(null)
  const bismillahRef = useRef<HTMLDivElement>(null)
  const particlesRef = useRef<HTMLDivElement>(null)
  const logoWrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (propLogoUrl) {
      setLogoUrl(propLogoUrl)
    }
  }, [propLogoUrl])

  useEffect(() => {
    let killed = false
    let tlInstance: any = null

    const init = async () => {
      const gsapModule = await import('gsap')
      const gsap = gsapModule.default || gsapModule
      if (killed) return

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tlInstance = tl

      tl.fromTo(
        bismillahRef.current,
        { y: -12, opacity: 0, scale: 0.95 },
        { y: 0, opacity: 0.95, scale: 1, duration: 0.5 }
      )
        .fromTo(
          ring1Ref.current,
          { scale: 0.6, opacity: 0, rotation: 35 },
          { scale: 1, opacity: 0.08, rotation: 0, duration: 0.5 },
          '-=0.25'
        )
        .fromTo(
          ring2Ref.current,
          { scale: 0.4, opacity: 0, rotation: -25 },
          { scale: 1, opacity: 0.05, rotation: 0, duration: 0.5 },
          '-=0.35'
        )
        .fromTo(
          glowRef.current,
          { scale: 0.3, opacity: 0 },
          { scale: 2, opacity: 0.1, duration: 0.8, ease: 'power2.out' },
          '-=0.35'
        )
        .fromTo(
          logoWrapperRef.current,
          { y: -25, scale: 1.35, opacity: 0, rotation: -4 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            rotation: 0,
            duration: 0.55,
            ease: 'back.out(1.6)',
          },
          '-=0.4'
        )
        .fromTo(
          textRef.current,
          { y: 16, opacity: 0, scale: 0.95 },
          { y: 0, opacity: 1, scale: 1, duration: 0.4 },
          '-=0.2'
        )
        .fromTo(
          subtitleRef.current,
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.3 },
          '-=0.1'
        )
        .fromTo(
          barRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.85, ease: 'power2.inOut' },
          '-=0.1'
        )
        .to({}, { duration: 0.15 })
        .to(bismillahRef.current, { y: -8, opacity: 0, duration: 0.25 }, 'exit')
        .to(
          glowRef.current,
          { scale: 2.5, opacity: 0, duration: 0.3, ease: 'power2.in' },
          'exit'
        )
        .to(ring1Ref.current, { scale: 1.25, opacity: 0, duration: 0.25 }, 'exit')
        .to(
          ring2Ref.current,
          { scale: 1.25, opacity: 0, duration: 0.25 },
          'exit+=0.03'
        )
        .to(
          logoWrapperRef.current,
          {
            y: -12,
            scale: 0.88,
            opacity: 0,
            duration: 0.28,
            ease: 'power2.in',
          },
          'exit'
        )
        .to(textRef.current, { y: -8, opacity: 0, duration: 0.25 }, 'exit+=0.03')
        .to(
          subtitleRef.current,
          { y: -6, opacity: 0, duration: 0.25 },
          'exit+=0.03'
        )
        .to(barRef.current, { opacity: 0, duration: 0.2 }, 'exit+=0.05')
        .call(() => setVisible(false))
    }

    init()

    return () => {
      killed = true
      if (tlInstance) tlInstance.kill()
    }
  }, [])

  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#F7F5F0] via-white to-[#ECE8DD] pointer-events-none">
      {/* Floating particles */}
      <div ref={particlesRef} className="absolute inset-0 pointer-events-none">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="absolute rounded-full animate-pulse"
            style={{
              width: `${4 + i * 3}px`,
              height: `${4 + i * 3}px`,
              left: `${15 + i * 14}%`,
              top: `${20 + (i % 3) * 25}%`,
              background:
                i % 2 === 0
                  ? 'var(--color-gold, #D4A853)'
                  : 'var(--color-emerald, #1A6B47)',
              opacity: 0.06,
              animationDelay: `${i * 0.8}s`,
              animationDuration: `${2.5 + i * 0.5}s`,
            }}
          />
        ))}
      </div>

      {/* Outer ring */}
      <div
        ref={ring1Ref}
        className="absolute w-72 h-72 rounded-full border border-[var(--color-emerald,#1A6B47)] pointer-events-none"
        style={{ opacity: 0 }}
      />

      {/* Inner ring */}
      <div
        ref={ring2Ref}
        className="absolute w-52 h-52 rounded-full border border-[var(--color-gold,#D4A853)] pointer-events-none"
        style={{ opacity: 0 }}
      />

      {/* Golden glow */}
      <div
        ref={glowRef}
        className="absolute w-36 h-36 rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, var(--color-gold, #D4A853) 0%, var(--color-emerald, #1A6B47) 40%, transparent 70%)',
          opacity: 0,
        }}
      />

      <div className="text-center relative z-10">
        <div
          ref={bismillahRef}
          className="arabic-quote text-2xl sm:text-3xl font-serif font-bold mb-4 tracking-wide select-none drop-shadow-sm"
          style={{
            fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', var(--font-arabic, serif), serif",
            color: 'var(--color-gold-dark, #B88F3D)',
            opacity: 0,
          }}
        >
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </div>

        <div className="relative inline-block">
          <div className="absolute inset-0 rounded-full bg-[var(--color-gold,#D4A853)] blur-2xl opacity-15 scale-150" />
          <div
            ref={logoWrapperRef}
            style={{ opacity: 0 }}
            className="relative mx-auto mb-4 h-16"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="PTDARRAHMAN"
                className="h-full w-auto object-contain"
              />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-950 border border-emerald-600/40 shadow-md flex items-center justify-center text-white font-serif font-bold text-3xl select-none">
                ار
              </div>
            )}
          </div>
        </div>

        <div
          ref={textRef}
          className="text-sm font-[var(--font-display,serif)] font-bold text-[var(--color-slate,#475569)] tracking-[0.3em] uppercase"
          style={{ opacity: 0 }}
        >
          PTDARRAHMAN
        </div>

        <div
          ref={subtitleRef}
          className="text-[10px] sm:text-xs text-[var(--text-muted,#94a3b8)] tracking-[0.18em] uppercase mt-1.5"
          style={{ opacity: 0 }}
        >
          <span className="text-[var(--color-gold,#D4A853)]">Quran </span>{' '}
          &amp; Digital Tahfidz Boarding School
        </div>

        <div className="flex justify-center mt-6">
          <div className="w-36 h-[2px] rounded-full bg-[var(--color-border,#e2e8f0)] overflow-hidden">
            <div
              ref={barRef}
              className="h-full rounded-full bg-gradient-to-r from-[var(--color-gold,#D4A853)] via-[var(--color-emerald,#1A6B47)] to-[var(--color-gold,#D4A853)] origin-left"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export default LoaderScreen
