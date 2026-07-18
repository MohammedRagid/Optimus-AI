interface HeroBottomBarProps {
  onOpenDashboard?: () => void;
}

export default function HeroBottomBar({ onOpenDashboard }: HeroBottomBarProps) {
  return (
    /* Vertically centered on the left edge */
    <div
      className="fixed left-8 top-1/2 z-20 fade-in"
      style={{ transform: 'translateY(-50%)', animationDelay: '0.9s' }}
    >
      <button
        onClick={onOpenDashboard}
        className="learn-more-link flex items-center gap-2 font-sans text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg px-2 py-1"
        aria-label="More about OptimusAI"
        style={{ color: '#1B3A5C' }}
      >
        <span>Workspace</span>
        {/* Arrow pointing right */}
        <svg
          className="bounce-arrow-right"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M3 8h10M8.5 3.5 13 8l-4.5 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
