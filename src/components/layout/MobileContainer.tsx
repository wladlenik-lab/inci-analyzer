import React, { useEffect, useState } from 'react';

export function MobileContainer({ children }: { children: React.ReactNode }) {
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
      className={`h-screen-safe sm:border-border-main bg-background relative flex w-full flex-col overflow-hidden sm:mx-auto sm:max-w-md sm:border-x ${isIOS && isStandalone ? 'shadow-none' : 'shadow-2xl'} `}
    >
      {children}
    </div>
  );
}
