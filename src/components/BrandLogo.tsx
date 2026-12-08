import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Creative Epique Study emblem combining an open book, folded spine geometry,
 * and a spark prism, cleanly responsive to both light and obsidian themes.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <span
      className={`${className} rounded-[11px] bg-[#141416] dark:bg-white text-white dark:text-[#0B0B0D] inline-flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.08)] shrink-0`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="w-[20px] h-[20px]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5.5 10.5C5.5 9.4 6.4 8.5 7.5 8.5C10.9 8.5 13.7 9.6 16 11.8C18.3 9.6 21.1 8.5 24.5 8.5C25.6 8.5 26.5 9.4 26.5 10.5V23C26.5 24.1 25.6 25 24.5 25C21.2 25 18.4 25.8 16 27.5C13.6 25.8 10.8 25 7.5 25C6.4 25 5.5 24.1 5.5 23V10.5Z"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M16 11.8V27.5"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M9.5 14.2C11.2 14.2 12.6 14.6 13.7 15.3M9.5 18.2C11.2 18.2 12.6 18.6 13.7 19.3M22.5 14.2C20.8 14.2 19.4 14.6 18.3 15.3M22.5 18.2C20.8 18.2 19.4 18.6 18.3 19.3"
          stroke="currentColor"
          strokeOpacity="0.58"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M16 4.2L17 6.8L19.6 7.8L17 8.8L16 11.4L15 8.8L12.4 7.8L15 6.8L16 4.2Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
};
