import React, { useEffect, useState } from 'react';

export type ContainerSize = 'compact' | 'wide' | 'dashboard';

const SIZE_CLASSES: Record<ContainerSize, string> = {
  compact: 'sm:max-w-md lg:max-w-2xl',
  wide: 'sm:max-w-md lg:max-w-5xl',
  dashboard: 'sm:max-w-md lg:max-w-6xl',
};

export function MobileContainer({
  children,
  size = 'compact',
}: {
  children: React.ReactNode;
  size?: ContainerSize;
}) {
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Detect if running as PWA in standalone mode
    const isInStandaloneMode = () => {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        // iOS Safari specific detection
        (window.navigator as { standalone?: boolean }).standalone === true
      );
    };

    // Detect iOS
    const isIOSDevice = () => {
      const userAgent = window.navigator.userAgent.toLowerCase();
      return (
        /iphone|ipad|ipod/.test(userAgent) ||
        (userAgent.includes('mac') && 'ontouchend' in document)
      );
    };

    setIsStandalone(isInStandaloneMode());
    setIsIOS(isIOSDevice());
  }, []);

  return (
    <div
      data-container-size={size}
      className={`h-screen-safe sm:border-border-main bg-background relative flex w-full flex-col overflow-hidden sm:mx-auto sm:border-x ${SIZE_CLASSES[size]} ${isIOS && isStandalone ? 'shadow-none' : 'shadow-2xl'} `}
    >
      {children}
    </div>
  );
}
