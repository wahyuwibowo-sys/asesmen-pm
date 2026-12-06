import React, { useState } from 'react';
import { DEFAULT_SCHOOL_LOGO } from '../data/seedData';

interface SchoolLogoProps {
  customLogoDataUrl?: string | null;
  schoolName: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SchoolLogoProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
};

export const SmkShieldSvg: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 100 116"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M50 4L92 18V56C92 84 72 103 50 112C28 103 8 84 8 56V18L50 4Z"
      fill="#0F2942"
      stroke="#0D9488"
      strokeWidth="4"
    />
    <path
      d="M50 13L83 24V55C83 78 67 94 50 102C33 94 17 78 17 55V24L50 13Z"
      fill="#163A5C"
    />
    <circle cx="50" cy="44" r="14" stroke="#F59E0B" strokeWidth="3.5" fill="none" />
    <path d="M50 26V62M36 44H64" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
    <path
      d="M27 68C35 63 42 63 50 68C58 73 65 73 73 68"
      stroke="#2DD4BF"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M31 78C38 74 44 74 50 78C56 82 62 82 69 78"
      stroke="#2DD4BF"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  customLogoDataUrl,
  schoolName,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = customLogoDataUrl || DEFAULT_SCHOOL_LOGO;

  if (imgFailed) {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
        <SmkShieldSvg className="w-full h-full" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Logo ${schoolName}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`object-contain shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    />
  );
};
