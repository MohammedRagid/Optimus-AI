'use client';

export default function OceanBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-0 h-screen w-full"
      style={{
        backgroundColor: 'rgb(238, 237, 228)',
        transform: 'translateZ(0)',
        willChange: 'transform',
      }}
    >
      {/* Bottom gradient fade */}
      <div
        className="absolute inset-x-0 bottom-0 z-[2] h-[24vh]"
        style={{
          background:
            'linear-gradient(to bottom, transparent 0%, rgba(238,237,228,0.72) 42%, rgb(238,237,228) 82%)',
        }}
      />

      {/* Video — visible immediately, no JS gate */}
      <video
        autoPlay
        muted
        playsInline
        loop
        preload="auto"
        src="/videos/light-waves.mp4"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.5,
          pointerEvents: 'none',
          transform: 'translateZ(0)',
          willChange: 'transform',
        }}
      />
    </div>
  );
}
