import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Epique Study Studio emblem styled cleanly as an adaptive SVG icon
 * that matches theme colors with no solid background box.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <span
      className={`${className} inline-flex items-center justify-center shrink-0 text-neutral-950 dark:text-white`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5.5 10.5C5.5 9.4 6.4 8.5 7.5 8.5C10.9 8.5 13.7 9.6 16 11.8C18.3 9.6 21.1 8.5 24.5 8.5C25.6 8.5 26.5 9.4 26.5 10.5V23C26.5 24.1 25.6 25 24.5 25C21.2 25 18.4 25.8 16 27.5C13.6 25.8 10.8 25 7.5 25C6.4 25 5.5 24.1 5.5 23V10.5Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M16 11.8V27.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M9.5 14.2C11.2 14.2 12.6 14.6 13.7 15.3M9.5 18.2C11.2 18.2 12.6 18.6 13.7 19.3M22.5 14.2C20.8 14.2 19.4 14.6 18.3 15.3M22.5 18.2C20.8 18.2 19.4 18.6 18.3 19.3"
          stroke="currentColor"
          strokeOpacity="0.6"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M16 4L17.2 6.8L20 8L17.2 9.2L16 12L14.8 9.2L12 8L14.8 6.8L16 4Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
};
