import React, { useEffect, useState, useRef } from 'react';
import { X, Flashlight, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { Html5Qrcode as Html5QrcodeType } from 'html5-qrcode';

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  onError?: () => void;
}

export function ScannerModal({ isOpen, onClose, onScan, onError }: ScannerModalProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [isScanning, setIsScanning] = useState(true);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const scannerRef = useRef<Html5QrcodeType | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setScanSuccess(false);
    setIsScanning(true);

    const startScanner = async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera API unavailable in insecure context");
        }
        const { Html5Qrcode } = await import('html5-qrcode');
        const html5QrCode = new Html5Qrcode("reader");
        scannerRef.current = html5QrCode;

        const config = {
          fps: 10,
          qrbox: { width: 250, height: 150 },
          aspectRatio: window.innerHeight / window.innerWidth,
        };

        const onSuccess = (decodedText: string) => {
          if (isMounted && isScanning) {
            setIsScanning(false);
            setScanSuccess(true);
            
            if (navigator.vibrate) {
              navigator.vibrate(200);
            }

            setTimeout(() => {
              onScan(decodedText);
            }, 500);
          }
        };

        try {
          await html5QrCode.start({ facingMode: "environment" }, config, onSuccess, () => {});
        } catch (envError) {
          const devices = await Html5Qrcode.getCameras();
          if (devices && devices.length > 0) {
            await html5QrCode.start(devices[0].id, config, onSuccess, () => {});
          } else {
            throw envError;
          }
        }

        if (isMounted) {
          // Check for torch support
          const track = html5QrCode.getRunningTrackCameraCapabilities();
          if (track && track.torchFeature().isSupported()) {
            setHasTorch(true);
          }
        }
      } catch (_err) {
        if (isMounted) {
          setShowFallback(true);
          onError?.();
        }
      }
    };

    startScanner();

    return () => {
      isMounted = false;
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch((err) => {
          if (import.meta.env.DEV) {
            console.error(err);
          }
        });
      }
    };
  }, [isOpen, onScan]);

  const toggleTorch = async () => {
    if (scannerRef.current && scannerRef.current.isScanning && hasTorch) {
      try {
        await scannerRef.current.applyVideoConstraints({
          advanced: [{ torch: !isTorchOn }]
        } as any);
        setIsTorchOn(!isTorchOn);
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error("Failed to toggle torch", err);
        }
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 p-safe pt-4 px-4 flex justify-end">
        <button 
          onClick={onClose}
          className="w-11 h-11 bg-black/50 backdrop-blur-md rounded-full flex items-center justify-center active:scale-95 transition-transform"
        >
          <X size={24} className="text-white" />
        </button>
      </div>

      {/* Scanner Container */}
      <div className="flex-1 relative overflow-hidden">
        <div id="reader" className="w-full h-full object-cover" />
        
        {/* Overlay */}
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
          {/* Frame */}
          <div className="relative w-[250px] h-[150px]">
            <motion.div 
              animate={{ 
                borderColor: scanSuccess ? '#4CAF50' : '#C8A882',
                scale: scanSuccess ? 1.05 : 1
              }}
              className={clsx(
                "absolute inset-0 border-2 transition-colors duration-300",
                scanSuccess ? "border-[#4CAF50]" : "border-[#C8A882]/50"
              )}
            />
            
            {/* Corners */}
            <div className={clsx("absolute top-0 left-0 w-4 h-4 border-t-4 border-l-4 transition-colors duration-300", scanSuccess ? "border-[#4CAF50]" : "border-[#C8A882]")} />
            <div className={clsx("absolute top-0 right-0 w-4 h-4 border-t-4 border-r-4 transition-colors duration-300", scanSuccess ? "border-[#4CAF50]" : "border-[#C8A882]")} />
            <div className={clsx("absolute bottom-0 left-0 w-4 h-4 border-b-4 border-l-4 transition-colors duration-300", scanSuccess ? "border-[#4CAF50]" : "border-[#C8A882]")} />
            <div className={clsx("absolute bottom-0 right-0 w-4 h-4 border-b-4 border-r-4 transition-colors duration-300", scanSuccess ? "border-[#4CAF50]" : "border-[#C8A882]")} />
          </div>

          <p className="font-sans text-[14px] text-white mt-6 bg-black/50 px-4 py-1.5 rounded-full backdrop-blur-sm">
            {scanSuccess ? t('scanner.success') : t('scanner.pointToBarcode')}
          </p>
        </div>
      </div>

      {/* Fallback manual input */}
      {showFallback && (
        <div className="absolute inset-0 z-20 bg-black/90 flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-xs bg-surface rounded-2xl p-5">
            <h3 className="font-sans font-semibold text-[16px] text-text-primary mb-1">{t('scanner.fallbackTitle')}</h3>
            <p className="text-[13px] text-text-secondary mb-4">{t('scanner.fallbackDesc')}</p>
            <input
              type="text"
              value={manualBarcode}
              onChange={(e) => setManualBarcode(e.target.value)}
              placeholder={t('scanner.manualPlaceholder')}
              className="w-full px-4 py-3 rounded-xl border border-border-main bg-background text-text-primary text-[14px] focus:outline-none focus:border-primary/50 mb-3"
            />
            <button
              onClick={() => { if (manualBarcode.trim()) { onScan(manualBarcode.trim()); } }}
              disabled={!manualBarcode.trim()}
              className="w-full h-11 bg-primary text-white rounded-xl font-medium text-[14px] disabled:opacity-50 active:scale-95 transition-transform"
            >
              {t('scanner.searchProduct')}
            </button>
            <button onClick={onClose} className="w-full h-11 mt-2 text-[14px] text-text-tertiary font-medium active:opacity-70">
              {t('scanner.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Footer / Controls */}
      <div className="absolute bottom-0 left-0 right-0 z-10 pb-safe pb-8 pt-4 flex justify-center">
        {hasTorch && (
          <button 
            onClick={toggleTorch}
            className={clsx(
              "w-14 h-14 rounded-full flex items-center justify-center active:scale-95 transition-all",
              isTorchOn ? "bg-white text-black" : "bg-black/50 text-white backdrop-blur-md border border-white/20"
            )}
          >
            <Flashlight size={24} />
          </button>
        )}
      </div>
    </div>
  );
}
