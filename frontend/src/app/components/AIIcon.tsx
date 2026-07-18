export default function AIIcon() {
  return (
    <div className="icon-pulse" aria-hidden="true">
      <svg
        width="52"
        height="52"
        viewBox="0 0 52 52"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="AI emblem"
      >
        {/* Outer decorative ring with dots */}
        <circle cx="26" cy="8" r="2" fill="#1B2B4B" opacity="0.5" />
        <circle cx="26" cy="44" r="2" fill="#1B2B4B" opacity="0.5" />
        <circle cx="8" cy="26" r="2" fill="#1B2B4B" opacity="0.5" />
        <circle cx="44" cy="26" r="2" fill="#1B2B4B" opacity="0.5" />

        {/* Central diamond */}
        <path
          d="M26 14 L32 26 L26 38 L20 26 Z"
          fill="none"
          stroke="#1B2B4B"
          strokeWidth="1.2"
          opacity="0.7"
        />

        {/* Key bow top */}
        <circle
          cx="26"
          cy="18"
          r="5"
          fill="none"
          stroke="#1B2B4B"
          strokeWidth="1.4"
        />
        <circle cx="26" cy="18" r="2" fill="#1B2B4B" opacity="0.5" />

        {/* Key shaft */}
        <line
          x1="26"
          y1="23"
          x2="26"
          y2="36"
          stroke="#1B2B4B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Key teeth */}
        <line
          x1="26"
          y1="28"
          x2="29"
          y2="28"
          stroke="#1B2B4B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line
          x1="26"
          y1="31"
          x2="30"
          y2="31"
          stroke="#1B2B4B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line
          x1="26"
          y1="34"
          x2="28"
          y2="34"
          stroke="#1B2B4B"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Decorative cross arms */}
        <line
          x1="14"
          y1="26"
          x2="20"
          y2="26"
          stroke="#1B2B4B"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.4"
        />
        <line
          x1="32"
          y1="26"
          x2="38"
          y2="26"
          stroke="#1B2B4B"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.4"
        />

        {/* Small star sparkles */}
        <path
          d="M40 14 L41 17 L44 18 L41 19 L40 22 L39 19 L36 18 L39 17 Z"
          fill="#1B2B4B"
          opacity="0.35"
        />
        <path
          d="M10 32 L11 34 L13 35 L11 36 L10 38 L9 36 L7 35 L9 34 Z"
          fill="#1B2B4B"
          opacity="0.25"
        />
      </svg>
    </div>
  );
}