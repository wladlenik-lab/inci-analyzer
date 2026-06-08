import React, { useEffect, useState, useRef } from 'react';
import { X, Camera, Image as ImageIcon, Flashlight, ChevronLeft, Loader2, CheckCircle2, AlertTriangle, XCircle, Lightbulb, Sun, ScanLine } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import { createWorker } from 'tesseract.js';
import { compressImage } from '../../services';
import { extractInciList } from '../../utils/inciParser';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';

interface PhotoScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecognized?: (base64Image: string) => void;
  onOcrText?: (text: string) => void;
  intent?: 'inci' | 'front';
  onCameraError?: () => void;
}

type ScannerState = 'camera' | 'preview' | 'loading' | 'error' | 'unreadable';

export function PhotoScannerModal({ isOpen, onClose, onRecognized, onOcrText, intent = 'inci', onCameraError }: PhotoScannerModalProps) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [state, setState] = useState<ScannerState>('camera');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isFlashOn, setIsFlashOn] = useState(false);
  const [loadingText, setLoadingText] = useState(t('photoScanner.loading1'));
  const [errorType, setErrorType] = useState<'timeout' | 'network' | 'not_cosmetic' | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [showTips, setShowTips] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  
  const [isLowLight, setIsLowLight] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Analyze brightness from video stream
  useEffect(() => {
    if (state !== 'camera' || !stream) return;
    
    const interval = setInterval(() => {
      if (!videoRef.current || !canvasRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Sample a small area for brightness
      canvas.width = 100;
      canvas.height = 100;
      ctx.drawImage(video, video.videoWidth/2 - 50, video.videoHeight/2 - 50, 100, 100, 0, 0, 100, 100);
      const imageData = ctx.getImageData(0, 0, 100, 100);
      const data = imageData.data;
      
      let r, g, b, avg;
      let colorSum = 0;
      for (let x = 0; x < data.length; x += 4) {
        r = data[x];
        g = data[x+1];
        b = data[x+2];
        avg = Math.floor((r + g + b) / 3);
        colorSum += avg;
      }
      const brightness = Math.floor(colorSum / (100 * 100));
      setIsLowLight(brightness < 45); // Threshold for low light
    }, 1000);

    return () => clearInterval(interval);
  }, [state, stream]);

  const scannerTips = [
    { icon: <Sun size={18} />, text: t('photoScanner.tipLight') || 'Хорошее освещение — ключ к успеху' },
    { icon: <ScanLine size={18} />, text: t('photoScanner.tipFocus') || 'Держите текст в фокусе и не трясите телефон' },
    { icon: <X size={18} />, text: t('photoScanner.tipFlat') || 'Разгладьте этикетку, чтобы текст был ровным' },
  ];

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
      if (import.meta.env.DEV) {
        console.error("Error accessing camera:", err);
      }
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
      if (!ctx) return;
      
      ctx.drawImage(video, 0, 0);

      // Apply image enhancement for OCR
      if (intent === 'inci') {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        
        // 1. Dynamic Contrast Enhancement
        const factor = isLowLight ? 1.5 : 1.2; 
        for (let i = 0; i < data.length; i += 4) {
          data[i] = factor * (data[i] - 128) + 128;
          data[i + 1] = factor * (data[i + 1] - 128) + 128;
          data[i + 2] = factor * (data[i + 2] - 128) + 128;
        }

        // 2. Simple Sharpening Convolution (3x3 kernel)
        // [ 0, -1,  0,
        //  -1,  5, -1,
        //   0, -1,  0 ]
        const sharpenKernel = [0, -1, 0, -1, 5, -1, 0, -1, 0];
        const sw = canvas.width;
        const sh = canvas.height;
        const output = ctx.createImageData(sw, sh);
        const outData = output.data;

        for (let y = 1; y < sh - 1; y++) {
          for (let x = 1; x < sw - 1; x++) {
            for (let c = 0; c < 3; c++) { // RGB
              let val = 0;
              for (let ky = 0; ky < 3; ky++) {
                for (let kx = 0; kx < 3; kx++) {
                  const idx = ((y + ky - 1) * sw + (x + kx - 1)) * 4 + c;
                  val += data[idx] * sharpenKernel[ky * 3 + kx];
                }
              }
              const outIdx = (y * sw + x) * 4 + c;
              outData[outIdx] = Math.min(255, Math.max(0, val));
            }
            outData[(y * sw + x) * 4 + 3] = 255; // Alpha
          }
        }
        ctx.putImageData(output, 0, 0);
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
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
      const res = await fetch(capturedImage);
      const blob = await res.blob();
      const file = new File([blob], "capture.jpg", { type: "image/jpeg" });

      // If parent provided onOcrText, perform local OCR via Tesseract.js
      if (onOcrText) {
        setLoadingText(t('photoScanner.ocrLoading') || 'Распознавание…');
        const imageUrl = URL.createObjectURL(file);
        let extractedText = '';
        let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
        try {
          setOcrProgress(0);
          worker = await createWorker('eng+rus', undefined, {
            logger: (m) => {
              if (m.status === 'recognizing text') {
                setOcrProgress(Math.round(m.progress * 100));
              }
            }
          });
          const result = await worker.recognize(imageUrl);
          extractedText = result.data.text?.trim() ?? '';
        } catch (ocrErr: unknown) {
          if (import.meta.env.DEV) {
            console.error('OCR worker error:', ocrErr);
          }
          setErrorType('network');
          setState('error');
          return;
        } finally {
          URL.revokeObjectURL(imageUrl);
          await worker?.terminate();
        }

        if (extractedText.length > 3) {
          let outputText = extractedText;
          if (intent === 'inci') {
            const inciList = extractInciList(extractedText);
            if (inciList.length > 0) outputText = inciList.join(', ');
          }
          onOcrText(outputText);
          onClose();
          return;
        }
        // Fall through to image-only path if OCR yielded nothing usable
      }

      const compressedBase64 = await compressImage(file);
      onRecognized?.(compressedBase64);
      onClose();
    } catch (err: unknown) {
      if (import.meta.env.DEV) {
        console.error("Recognition error:", err);
      }
      if (retryCount < 1) {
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
        if (import.meta.env.DEV) {
          console.error("Flash not supported", err);
        }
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

          {/* Visual Overlay / Scanning Frame */}
          <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
            <div className="relative w-72 h-40">
              {/* Corner borders */}
              <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-primary rounded-tl-xl" />
              <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-primary rounded-tr-xl" />
              <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-primary rounded-bl-xl" />
              <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-primary rounded-br-xl" />
              
              {/* Animated scanning line */}
              <motion.div 
                animate={{ top: ['0%', '100%', '0%'] }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                className="absolute left-2 right-2 h-0.5 bg-primary/40 shadow-[0_0_8px_rgba(var(--color-primary),0.6)]"
              />
              
              <div className="absolute -bottom-10 left-0 right-0 text-center">
                <span className="bg-black/40 backdrop-blur-md text-white text-[11px] px-3 py-1 rounded-full border border-white/10">
                  {t('photoScanner.hint') || 'Поместите текст состава в эту область'}
                </span>
              </div>
            </div>
          </div>
          
          {/* Top Panel */}
          <div className="absolute top-0 left-0 right-0 h-[100px] bg-linear-to-b from-black/60 to-transparent z-10 px-4 pt-safe">
            <div className="flex items-center justify-between h-14">
              <button onClick={onClose} className="w-11 h-11 flex items-center justify-center active:opacity-50">
                <X size={24} className="text-white" />
              </button>
              <div className="text-center">
                <h2 className="font-sans font-semibold text-[16px] text-white shadow-sm">
                  {intent === 'front' ? t('photoScanner.recognitionTitle') : t('photoScanner.title')}
                </h2>
                <p className="font-sans text-[13px] text-white/80">
                  {intent === 'front' ? t('photoScanner.takePhoto') : t('photoScanner.subtitle')}
                </p>
              </div>
              <button onClick={() => setShowTips(true)} className="w-11 h-11 flex items-center justify-center active:opacity-50">
                <Lightbulb size={22} className="text-white" />
              </button>
            </div>
          </div>

          {/* Tips Overlay */}
          <AnimatePresence>
            {showTips && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-20 bg-black/80 flex items-center justify-center p-6"
              >
                <div className="bg-surface rounded-2xl p-5 w-full max-w-xs">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-sans font-semibold text-[16px] text-text-primary">{t('photoScanner.tipsTitle')}</h3>
                    <button onClick={() => setShowTips(false)} className="p-1 text-text-tertiary hover:text-text-secondary">
                      <X size={18} />
                    </button>
                  </div>
                  <ul className="space-y-2">
                    <li className="flex items-start gap-2 text-[13px] text-text-secondary">
                      <span className="text-primary mt-0.5">1.</span> {t('photoScanner.tipHold')}
                    </li>
                    <li className="flex items-start gap-2 text-[13px] text-text-secondary">
                      <span className="text-primary mt-0.5">2.</span> {t('photoScanner.tipLight')}
                    </li>
                    <li className="flex items-start gap-2 text-[13px] text-text-secondary">
                      <span className="text-primary mt-0.5">3.</span> {t('photoScanner.tipFocus')}
                    </li>
                    <li className="flex items-start gap-2 text-[13px] text-text-secondary">
                      <span className="text-primary mt-0.5">4.</span> {t('photoScanner.tipShadow')}
                    </li>
                  </ul>
                  <button onClick={() => setShowTips(false)} className="w-full h-11 bg-primary text-white rounded-xl font-medium text-[14px] mt-4 active:scale-95 transition-transform">
                    {t('photoScanner.gotIt')}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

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
                        ? t('photoScanner.pointAtFront') 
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

          {/* Not Cosmetic / Low Light Toast */}
          <AnimatePresence>
            {(errorType === 'not_cosmetic' || isLowLight) && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className={clsx(
                  "absolute bottom-40 left-4 right-4 p-3 rounded-xl flex items-center shadow-lg z-20",
                  isLowLight ? "bg-amber-500 text-white" : "bg-orange-500 text-white"
                )}
              >
                {isLowLight ? <Sun size={18} className="mr-2" /> : <AlertTriangle size={18} className="mr-2" />}
                <span className="font-sans text-[13px]">
                  {isLowLight ? (t('photoScanner.lowLightWarning') || 'Слишком темно. Включите фонарик.') : t('photoScanner.notCosmetic')}
                </span>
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
            <div className="relative w-[200px] h-1 bg-white/10 rounded-full overflow-hidden mb-4">
              {ocrProgress > 0 ? (
                <div className="absolute inset-y-0 left-0 bg-[#C8A882] rounded-full transition-all duration-300" style={{ width: `${ocrProgress}%` }} />
              ) : (
                <>
                  <motion.div 
                    animate={{ top: ['0%', '100%', '0%'] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute left-0 right-0 h-0.5 bg-[#C8A882] shadow-[0_0_10px_#C8A882]"
                    style={{ position: 'absolute' }}
                  />
                  <motion.div 
                    animate={{ y: [-100, 100, -100] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    className="w-full h-0.5 bg-[#C8A882] shadow-[0_0_8px_#C8A882]"
                  />
                </>
              )}
            </div>
            {ocrProgress > 0 && (
              <p className="font-sans text-[12px] text-white/70 mb-4">{ocrProgress}%</p>
            )}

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
