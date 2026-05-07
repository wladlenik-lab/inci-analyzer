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
        (window.navigator as any).standalone === true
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
      className={`
        w-full h-screen-safe 
        sm:max-w-md sm:mx-auto sm:border-x sm:border-border-main 
        bg-background flex flex-col relative overflow-hidden 
        ${isIOS && isStandalone ? 'shadow-none' : 'shadow-2xl'}
      `}
    >
      {children}
    </div>
  );
}
