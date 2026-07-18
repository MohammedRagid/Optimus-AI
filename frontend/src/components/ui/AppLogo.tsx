'use client';

import React, { memo, useMemo } from 'react';
import Image from 'next/image';
import AppIcon from './AppIcon';

interface AppLogoProps {
  /** Image source (optional — defaults to 256px logo) */
  src?: string;
  /** Fallback icon name when no image */
  iconName?: string;
  /** Rendered size in px */
  size?: number;
  className?: string;
  onClick?: () => void;
}

const AppLogo = memo(function AppLogo({
  src = '/assets/images/app_logo.png',
  iconName = 'SparklesIcon',
  size = 64,
  className = '',
  onClick,
}: AppLogoProps) {
  const containerClassName = useMemo(() => {
    const classes = ['flex items-center'];
    if (onClick) classes.push('cursor-pointer hover:opacity-80 transition-opacity');
    if (className) classes.push(className);
    return classes.join(' ');
  }, [onClick, className]);

  return (
    <div className={containerClassName} onClick={onClick}>
      {src ? (
        <Image
          src={src}
          alt="Optimus AI"
          width={size}
          height={size}
          className="flex-shrink-0"

          priority
          unoptimized={src.endsWith('.svg')}
        />
      ) : (
        <AppIcon name={iconName} size={size} className="flex-shrink-0" />
      )}
    </div>
  );
});

export default AppLogo;
