import React, { useEffect, useState, useRef } from 'react';
import { X, Camera, Image as ImageIcon, Flashlight, ChevronLeft, Loader2, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import { compressImage } from '../../services';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

interface PhotoScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecognized: (base64Image: string) => void;
  intent?: 'inci' | 'front';
  onCameraError?: () => void;
}

type ScannerState = 'camera' | 'preview' | 'loading' | 'error' | 'unreadable';

export function PhotoScannerModal({ isOpen, onClose, onRecognized, intent = 'inci', onCameraError }: PhotoScannerModalProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [state, setState] = useState<ScannerState>('camera');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [loadingText, setLoadingText] = useState(t('photoScanner.loading1'));
  const [errorType, setErrorType] = useState<'timeout' | 'network' | 'not_cosmetic' | null>(null);
  const [showHint, setShowHint] = useState(true);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (isOpen && state === 'camera') {
      startCamera();
    } else if (!isOpen) {
      stopCamera();
    }
    
    return () => stopCamera();
  }, [isOpen, state]);

  useEffect(() => {
    if (state === 'loading') {
      const texts = [
        t('photoScanner.loading1'),
        t('photoScanner.loading2'),
        t('photoScanner.loading3')
      ];
      let i = 0;
      const interval = setInterval(() => {
        i = (i + 1) % texts.length;
        setLoadingText(texts[i]);
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [state]);

  useEffect(() => {
    if (showHint) {
      const timer = setTimeout(() => setShowHint(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showHint]);

  const startCamera = async () => {
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera API unavailable in insecure context");
      }
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      setStream(newStream);
      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      onCameraError?.();
      onClose();
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const takePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg');
      setCapturedImage(dataUrl);
      setState('preview');
      
      if (navigator.vibrate) {
        navigator.vibrate(100);
      }
    }
  };

  const handleGalleryPick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement;
      const file = target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          setCapturedImage(event.target?.result as string);
          setState('preview');
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  const recognize = async (retryCount = 0) => {
    if (!capturedImage) return;
    
    setState('loading');
    setErrorType(null);

    try {
      // Convert dataUrl to File-like object for compression
      const res = await fetch(capturedImage);
      const blob = await res.blob();
      const file = new File([blob], "capture.jpg", { type: "image/jpeg" });
      
      const compressedBase64 = await compressImage(file);
      
      onRecognized(compressedBase64);
      onClose();
      
    } catch (err: unknown) {
      console.error("Recognition error:", err);
      if (retryCount < 1) {
        // Auto retry once
        recognize(retryCount + 1);
      } else {
        const errorMessage = err instanceof Error ? err.message : String(err);
        setErrorType(errorMessage?.includes('timeout') ? 'timeout' : 'network');
        setState('error');
      }
    }
  };

  const toggleFlash = async () => {
    if (stream) {
      const track = stream.getVideoTracks()[0];
      try {
        await track.applyConstraints({
          advanced: [{ torch: !isFlashOn }]
        } as any);
        setIsFlashOn(!isFlashOn);
      } catch (err) {
        console.error("Flash not supported", err);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col overflow-hidden">
      <canvas ref={canvasRef} className="hidden" />
      
      {/* Camera View */}
      {state === 'camera' && (
        <div className="relative flex-1 flex flex-col">
          <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            className="absolute inset-0 w-full h-full object-cover"
          />
          
          {/* Top Panel */}
          <div className="absolute top-0 left-0 right-0 h-[100px] bg-gradient-to-b from-black/60 to-transparent z-10 px-4 pt-safe">
            <div className="flex items-center justify-between h-14">
              <button onClick={onClose} className="w-11 h-11 flex items-center justify-center active:opacity-50">
                <X size={24} className="text-white" />
              </button>
              <div className="text-center">
                <h2 className="font-sans font-semibold text-[16px] text-white shadow-sm">
                  {intent === 'front' ? "Распознавание банки" : t('photoScanner.title')}
                </h2>
                <p className="font-sans text-[13px] text-white/80">
                  {intent === 'front' ? "Сфотографируйте средство" : t('photoScanner.subtitle')}
                </p>
              </div>
              <div className="w-11" /> {/* Spacer */}
            </div>
          </div>

          {/* Central Zone / Frame */}
          <div className="flex-1 flex items-center justify-center p-5">
            <div className="relative w-full h-[55%] max-w-[400px]">
              {/* Corners */}
              <motion.div 
                animate={{ opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-0"
              >
                <div className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#C8A882] rounded-tl-[2px]" />
                <div className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#C8A882] rounded-tr-[2px]" />
                <div className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#C8A882] rounded-bl-[2px]" />
                <div className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#C8A882] rounded-br-[2px]" />
              </motion.div>

              <AnimatePresence>
                {showHint && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 flex items-center justify-center text-center px-10"
                  >
                    <p className="font-sans text-[14px] text-white shadow-md">
                      {intent === 'front' 
                        ? "Наведите камеру на лицевую сторону средства" 
                        : t('photoScanner.hint')}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Bottom Panel */}
          <div className="absolute bottom-0 left-0 right-0 h-[160px] bg-gradient-to-t from-black/70 to-transparent z-10 px-8 pb-safe flex flex-col items-center justify-center">
            <div className="flex items-center justify-between w-full max-w-[320px]">
              {/* Gallery */}
              <button 
                onClick={handleGalleryPick}
                className="flex flex-col items-center space-y-1 active:scale-95 transition-transform"
              >
                <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-[14px] flex items-center justify-center">
                  <ImageIcon size={26} className="text-white" />
                </div>
                <span className="font-sans text-[11px] text-white">{t('photoScanner.gallery')}</span>
              </button>

              {/* Shutter */}
              <button 
                onClick={takePhoto}
                className="relative w-[76px] h-[76px] flex items-center justify-center active:scale-90 transition-transform"
              >
                <div className="absolute inset-0 border-[3px] border-white rounded-full" />
                <div className="w-[62px] h-[62px] bg-white rounded-full" />
              </button>

              {/* Flashlight */}
              <button 
                onClick={toggleFlash}
                className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center active:scale-95 transition-transform"
              >
                <Flashlight size={26} className={clsx(isFlashOn ? "text-yellow-400" : "text-white")} />
              </button>
            </div>
            
            <p className="font-sans text-[12px] text-white/60 mt-4">{t('photoScanner.holdSteady')}</p>
          </div>

          {/* Not Cosmetic Toast */}
          <AnimatePresence>
            {errorType === 'not_cosmetic' && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="absolute bottom-40 left-4 right-4 bg-orange-500 text-white p-3 rounded-xl flex items-center shadow-lg z-20"
              >
                <AlertTriangle size={18} className="mr-2" />
                <span className="font-sans text-[13px]">{t('photoScanner.notCosmetic')}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Preview View */}
      {state === 'preview' && capturedImage && (
        <div className="relative flex-1 flex flex-col">
          <img src={capturedImage} className="absolute inset-0 w-full h-full object-cover" alt="Capture" />
          
          <button 
            onClick={() => setState('camera')}
            className="absolute top-safe pt-4 left-4 w-11 h-11 bg-black/30 backdrop-blur-md rounded-full flex items-center justify-center active:opacity-50 z-10"
          >
            <ChevronLeft size={24} className="text-white" />
          </button>

          <div className="absolute bottom-0 left-0 right-0 bg-black/75 backdrop-blur-xl p-6 pb-safe flex flex-col items-center">
            <h3 className="font-sans font-semibold text-[17px] text-white">{t('photoScanner.isReadable')}</h3>
            <p className="font-sans text-[13px] text-white/75 mt-1">{t('photoScanner.makeSureClear')}</p>
            
            <button 
              onClick={() => recognize()}
              className="w-full h-[54px] bg-[#C8A882] rounded-2xl font-sans font-semibold text-[16px] text-white mt-4 active:scale-[0.98] transition-transform"
            >
              ✓ {t('photoScanner.yesRecognize')}
            </button>
            
            <button 
              onClick={() => setState('camera')}
              className="w-full h-[48px] border-[1.5px] border-white/60 rounded-2xl font-sans font-semibold text-[15px] text-white mt-2 active:scale-[0.98] transition-transform"
            >
              ↺ {t('photoScanner.retake')}
            </button>
          </div>
        </div>
      )}

      {/* Loading View */}
      {state === 'loading' && capturedImage && (
        <div className="relative flex-1 flex flex-col">
          <img src={capturedImage} className="absolute inset-0 w-full h-full object-cover" alt="Processing" />
          <div className="absolute inset-0 bg-black/82 flex flex-col items-center justify-center">
            <div className="relative w-[200px] h-1 bg-white/10 rounded-full overflow-hidden mb-8">
              <motion.div 
                animate={{ top: ['0%', '100%', '0%'] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                className="absolute left-0 right-0 h-0.5 bg-[#C8A882] shadow-[0_0_10px_#C8A882]"
                style={{ position: 'absolute' }}
              />
              {/* Better scan line animation */}
              <motion.div 
                animate={{ y: [-100, 100, -100] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                className="w-full h-0.5 bg-[#C8A882] shadow-[0_0_8px_#C8A882]"
              />
            </div>
            
            <AnimatePresence mode="wait">
              <motion.p 
                key={loadingText}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="font-sans text-[16px] text-white"
              >
                {loadingText}
              </motion.p>
            </AnimatePresence>
            <p className="font-sans text-[12px] text-white/50 mt-2">{t('photoScanner.takesTime')}</p>
          </div>
        </div>
      )}

      {/* Unreadable View */}
      {state === 'unreadable' && (
        <div className="flex-1 bg-background flex flex-col items-center justify-center p-8 text-center">
          <div className="text-[64px] mb-6">😕</div>
          <h2 className="font-sans font-bold text-[20px] text-text-primary mb-2">{t('photoScanner.unreadableTitle')}</h2>
          <p className="font-sans text-[15px] text-text-secondary mb-8">
            {t('photoScanner.unreadableSubtitle')}
          </p>
          
          <div className="w-full bg-surface-secondary rounded-2xl p-5 text-left mb-8">
            <p className="font-sans font-semibold text-[14px] text-text-primary mb-3">{t('photoScanner.try')}:</p>
            <ul className="space-y-2">
              <li className="font-sans text-[14px] text-text-secondary flex items-start">
                <span className="text-primary mr-2">•</span> {t('photoScanner.tip1')}
              </li>
              <li className="font-sans text-[14px] text-text-secondary flex items-start">
                <span className="text-primary mr-2">•</span> {t('photoScanner.tip2')}
              </li>
              <li className="font-sans text-[14px] text-text-secondary flex items-start">
                <span className="text-primary mr-2">•</span> {t('photoScanner.tip3')}
              </li>
              <li className="font-sans text-[14px] text-text-secondary flex items-start">
                <span className="text-primary mr-2">•</span> {t('photoScanner.tip4')}
              </li>
            </ul>
          </div>

          <button 
            onClick={() => setState('camera')}
            className="w-full h-[54px] bg-[#C8A882] rounded-2xl font-sans font-semibold text-[16px] text-white mb-4 active:scale-95 transition-transform"
          >
            📷 {t('photoScanner.retake')}
          </button>
          
          <button 
            onClick={() => {
              onClose();
              // Focus textarea logic in parent
            }}
            className="font-sans font-medium text-[15px] text-[#C8A882] active:opacity-50"
          >
            {t('photoScanner.enterManually')} →
          </button>
        </div>
      )}

      {/* Error View */}
      {state === 'error' && (
        <div className="flex-1 bg-background flex flex-col items-center justify-center p-8 text-center">
          <div className="text-[64px] mb-6">⚠️</div>
          <h2 className="font-sans font-bold text-[20px] text-text-primary mb-2">{t('photoScanner.errorTitle')}</h2>
          <p className="font-sans text-[15px] text-text-secondary mb-8">
            {t('photoScanner.errorSubtitle')}
          </p>
          
          <button 
            onClick={() => recognize()}
            className="w-full h-[54px] bg-[#C8A882] rounded-2xl font-sans font-semibold text-[16px] text-white mb-4 active:scale-95 transition-transform"
          >
            {t('photoScanner.tryAgain')}
          </button>
          
          <button 
            onClick={() => {
              onClose();
            }}
            className="w-full h-[54px] bg-surface border-[1.5px] border-border-main rounded-2xl font-sans font-semibold text-[16px] text-text-primary active:scale-95 transition-transform"
          >
            {t('photoScanner.enterManually')}
          </button>
        </div>
      )}
    </div>
  );
}
