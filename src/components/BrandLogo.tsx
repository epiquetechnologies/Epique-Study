import React from 'react';

interface BrandLogoProps {
  className?: string;
}

/**
 * Custom BrandLogo header emblem using the user's uploaded icon asset
 * with the text cropped out cleanly.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <span
      className={`${className} rounded-[22%] overflow-hidden inline-flex items-center justify-center shrink-0 shadow-[0_1px_6px_rgba(0,0,0,0.08)] bg-white dark:bg-[#141416]`}
      aria-hidden="true"
    >
      <img
        src="/assets/aistudio/Gemini_Generated_Image_48snl648snl648sn__1__0cb0e546.jpeg"
        alt="Epique Study Studio"
        className="w-[170%] h-[170%] object-cover object-top scale-110"
      />
    </span>
  );
};
