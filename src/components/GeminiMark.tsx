import { useId } from "react";

interface GeminiMarkProps {
  className?: string;
  spinning?: boolean;
}

export function GeminiMark({ className = "w-6 h-6", spinning = false }: GeminiMarkProps) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} shrink-0 ${spinning ? "animate-spin [animation-duration:2.6s]" : ""}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="52%" stopColor="#7B6FE0" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        d="M14 1.5C14 8.40356 19.5964 14 26.5 14C19.5964 14 14 19.5964 14 26.5C14 19.5964 8.40356 14 1.5 14C8.40356 14 14 8.40356 14 1.5Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
