import React, { useEffect, useState } from 'react';

export type ContainerSize = 'compact' | 'wide' | 'dashboard';

const SIZE_CLASSES: Record<ContainerSize, string> = {
  compact: 'sm:max-w-md lg:max-w-3xl',
  wide: 'sm:max-w-md lg:max-w-6xl',
  dashboard: 'sm:max-w-md lg:max-w-7xl',
};

export function MobileContainer({
  children,
  sidebar,
  size = 'compact',
}: {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
  size?: ContainerSize;
}) {
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isInStandaloneMode = () => {
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true
      );
    };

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
      className={`h-screen-safe sm:border-border-light bg-background relative flex w-full flex-col overflow-hidden sm:mx-auto sm:border-x lg:flex-row ${SIZE_CLASSES[size]} ${isIOS && isStandalone ? 'shadow-none' : 'sm:shadow-xl'}`}
    >
      {sidebar}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
