'use client';

import Image from 'next/image';

interface HeroNavProps {
  onLogin: () => void;
  onSignup: () => void;
  onSignOut?: () => void;
  onDashboard?: () => void;
  isAuthenticated?: boolean;
}

export default function HeroNav({ onLogin, onSignup, onSignOut, onDashboard, isAuthenticated }: HeroNavProps) {
  return (
    <nav
      className="relative z-20 flex items-center justify-between px-6 md:px-10 pt-5 pb-4 fade-in"
      style={{ animationDelay: '0.1s' }}
    >
      {/* Logo */}
      <a
        href="/"
        className="flex items-center gap-2.5 select-none hover:opacity-85 transition-opacity"
        aria-label="Optimus AI home"
      >
        <Image
          src="/assets/images/app_logo_128.png"
          alt="Optimus AI"
          width={36}
          height={36}
          priority
          className="flex-shrink-0"
        />
        <span
          className="text-primary text-2xl md:text-3xl font-light tracking-tight"
          style={{
            fontFamily: 'var(--font-cormorant), "Cormorant Garamond", Georgia, serif',
            fontStyle: 'italic',
            letterSpacing: '-0.01em',
          }}
        >
          Optimus AI
        </span>
      </a>

      {/* Auth buttons */}
      <div className="flex items-center gap-2">
        {isAuthenticated ? (
          <>
            {onDashboard && (
              <button
                onClick={onDashboard}
                className="text-primary font-sans text-sm font-medium px-4 py-2 rounded-full hover:bg-black/8 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Workspace"
              >
                Workspace
              </button>
            )}
            <button
              onClick={onSignOut}
              className="glass-nav-btn text-primary font-sans text-sm font-medium px-5 py-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Sign out"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <button
              onClick={onLogin}
              className="text-primary font-sans text-sm font-medium px-4 py-2 rounded-full hover:bg-black/8 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Log in"
            >
              Log in
            </button>
            <button
              onClick={onSignup}
              className="glass-nav-btn text-primary font-sans text-sm font-medium px-5 py-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Sign up"
            >
              Sign up
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
