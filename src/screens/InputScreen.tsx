import React, { useState, useRef } from 'react';
import { ChevronLeft, Info, X, ClipboardPaste, Trash2, Search, Camera, Image as ImageIcon, ScanLine } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { analyzeTextThroughAPI, analyzePhotoThroughAPI, compressImage, fetchBarcodeProduct, recognizeFrontPhotoObject } from '../services/apiClient';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { ScannerModal } from '../components/scanner/ScannerModal';
import { PhotoScannerModal } from '../components/scanner/PhotoScannerModal';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router-dom';

export function InputScreen() {
  const { selectedSubcategory, setCurrentAnalysis, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [showBanner, setShowBanner] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pasteError, setPasteError] = useState(false);
  
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPhotoScannerOpen, setIsPhotoScannerOpen] = useState(false);
  const [scannerIntent, setScannerIntent] = useState<'inci' | 'front'>('inci');
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isBarcodeLoading, setIsBarcodeLoading] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handlePaste = async () => {
    try {
      setPasteError(false);
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText) {
        const el = textareaRef.current;
        if (!el) {
          setText(prev => prev + clipboardText);
          return;
        }
        const start = el.selectionStart ?? text.length;
        const end = el.selectionEnd ?? text.length;
        const nextValue = text.slice(0, start) + clipboardText + text.slice(end);
        setText(nextValue);
        requestAnimationFrame(() => {
          el.focus();
          const nextPos = start + clipboardText.length;
          el.setSelectionRange(nextPos, nextPos);
        });
      }
    } catch (err) {
      console.error('Failed to read clipboard contents: ', err);
      setPasteError(true);
      textareaRef.current?.focus();
      setTimeout(() => setPasteError(false), 5000);
    }
  };

  const handleClear = () => {
    setText('');
    textareaRef.current?.focus();
  };

  const handleScannerClick = () => {
    setIsActionSheetOpen(true);
  };

  const startBarcodeScanner = async () => {
    setIsActionSheetOpen(false);
    if (!navigator.onLine) {
      addToast(t('input.noInternetScanner'), "error");
      return;
    }
    setIsScannerOpen(true);
  };

  const startPhotoScanner = async (intent: 'inci' | 'front') => {
    setIsActionSheetOpen(false);
    if (!navigator.onLine) {
      addToast(t('input.noInternetPhoto'), "error");
      return;
    }
    setScannerIntent(intent);
    setIsPhotoScannerOpen(true);
  };

  const startGalleryScanner = () => {
    setIsActionSheetOpen(false);
    if (!navigator.onLine) {
      addToast(t('input.noInternetPhoto'), "error");
      return;
    }
    galleryInputRef.current?.click();
  };

  const processPhotoAnalysis = async (base64Image: string) => {
    if (!selectedSubcategory) return;
    setIsAnalyzing(true);
    setProgressText(t('input.aiAnalyzing'));

    try {
      const analysis = await analyzePhotoThroughAPI(base64Image, selectedSubcategory, profile);
      setCurrentAnalysis(analysis);
      navigate('/result');
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    } catch (err: any) {
      console.error("Photo analysis error:", err);
      addToast(err.message || t('input.searchError'), "error");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const processFrontRecognition = async (base64Image: string) => {
     setIsAnalyzing(true);
     setProgressText(t('input.recognizingProduct'));
     try {
         // Need to convert base64Image to File for the API client
         const res = await fetch(base64Image);
         const blob = await res.blob();
         const file = new File([blob], "front.jpg", { type: "image/jpeg" });

         const result = await recognizeFrontPhotoObject(file);

         if (result.ingredientsText) {
             setText(result.ingredientsText);
             addToast(t('input.recognizedSuccess', { brand: result.brand || '', product: result.productName || '' }), 'success');
         } else {
             if (result.productName) {
                 addToast(t('input.recognizedNoIngredients', { brand: result.brand || '', product: result.productName || '' }), 'warning');
             } else {
                 addToast(t('input.recognitionFailed'), 'error');
             }
         }
     } catch(err: any) {
         console.error("Front recognition error:", err);
         addToast(t('input.searchError'), "error");
     } finally {
         setIsAnalyzing(false);
     }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setProgressText(t('input.step1'));

    try {
      const compressedBase64 = await compressImage(file);
      await processPhotoAnalysis(compressedBase64);
    } catch (err: any) {
      console.error("Gallery compress error:", err);
      addToast(t('input.searchError'), "error");
      setIsAnalyzing(false);
    } finally {
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handlePhotoRecognized = async (base64Image: string) => {
    if (scannerIntent === 'front') {
        await processFrontRecognition(base64Image);
    } else {
        await processPhotoAnalysis(base64Image);
    }
  };

  const handleScan = async (barcode: string) => {
    setIsScannerOpen(false);
    setIsBarcodeLoading(true);
    
    try {
      const result = await fetchBarcodeProduct(barcode);
      
      if (result) {
        if (result.ingredients_text && result.ingredients_text.trim() !== '') {
          setText(result.ingredients_text);
          addToast(t('input.productFound', { name: result.product_name || '' }), "success");
        } else {
          addToast(t('input.noIngredients'), "warning");
        }
      } else {
        addToast(t('input.barcodeNotFound'), "error", 3000, {
          label: t('input.scanAgain'),
          onClick: () => setIsScannerOpen(true)
        });
      }
    } catch (error) {
      addToast(t('input.searchError'), "error");
    } finally {
      setIsBarcodeLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!text.trim() || !selectedSubcategory) return;
    
    setIsAnalyzing(true);
    
    const steps = [
      t('input.step1'),
      t('input.step2'),
      t('input.step3'),
      t('input.step4')
    ];
    
    // Quick fake progress indication for UX
    const timer = setInterval(() => {
        setProgressText(prev => {
            const idx = steps.indexOf(prev);
            return idx >= 0 && idx < steps.length - 1 ? steps[idx + 1] : prev;
        });
    }, 800);
    setProgressText(steps[0]);

    try {
        const analysis = await analyzeTextThroughAPI(text, selectedSubcategory, profile);
        setCurrentAnalysis(analysis);
        navigate('/result');
    } catch (err: any) {
        console.error("Analysis Error:", err);
        addToast(err.message || t('input.analysisError'), "error");
    } finally {
        clearInterval(timer);
        setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative min-h-0">
      {/* Header */}
      <div className="pt-4 px-2 flex items-center relative h-14 shrink-0">
        <button 
          onClick={() => navigate('/subcategory')}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2 z-10"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[18px] text-text-primary">{selectedSubcategory?.title}</h1>
          <p className="font-sans text-[13px] text-text-secondary">{t('input.title')}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-24">
        {/* Banner */}
        <AnimatePresence>
          {showBanner && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mx-4 mt-4 bg-surface-secondary border border-border-main rounded-xl p-3 flex items-start relative"
            >
              <Info size={18} className="text-text-secondary mt-0.5 shrink-0 mr-2" />
              <p className="font-sans text-[13px] text-text-secondary pr-6 leading-relaxed">
                {t('input.banner')}
              </p>
              <button 
                onClick={() => setShowBanner(false)}
                className="absolute top-2 right-2 p-1 active:opacity-50"
              >
                <X size={16} className="text-text-tertiary" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Textarea */}
        <div className="mx-4 mt-4 relative">
          <motion.textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
            transition={{ duration: 0.4 }}
            placeholder={t('input.placeholder')}
            className={clsx(
              "w-full min-h-[180px] max-h-[300px] bg-surface border-[1.5px] rounded-2xl p-3.5 font-sans text-[14px] text-text-primary placeholder:text-[#BBBBBB] focus:outline-none transition-colors resize-none border-border-main focus:border-primary"
            )}
          />
          <span className="absolute bottom-3 right-3 font-sans text-[11px] text-[#BBBBBB]">
            {t('input.charCount', { count: text.length })}
          </span>
        </div>

        <AnimatePresence>
          {pasteError && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mx-4 mt-2 bg-status-warning-light border border-status-warning-border rounded-xl p-2.5 flex items-center"
            >
              <Info size={16} className="text-status-warning mr-2 shrink-0" />
              <p className="font-sans text-[12px] text-status-warning">
                {t('input.pasteError')}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Buttons */}
        <div className="mx-4 mt-3 flex space-x-2">
          <button 
            onClick={handlePaste}
            className="flex-1 h-11 bg-surface border-[1.5px] border-primary rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <ClipboardPaste size={16} className="text-primary" />
            <span className="font-sans font-medium text-[14px] text-primary">{t('input.paste')}</span>
          </button>
          <button 
            onClick={handleClear}
            className="flex-1 h-11 bg-surface border-[1.5px] border-border-main rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <Trash2 size={16} className="text-text-secondary" />
            <span className="font-sans font-medium text-[14px] text-text-secondary">{t('input.clear')}</span>
          </button>
        </div>

        {/* Scanner */}
        <div className="mx-4 mt-2">
          <button 
            onClick={handleScannerClick}
            disabled={isBarcodeLoading}
            className="w-full h-11 bg-primary-light rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-transform disabled:opacity-70 disabled:active:scale-100"
          >
            <Camera size={16} className="text-primary" />
            <span className="font-sans font-medium text-[14px] text-primary">
              {isBarcodeLoading ? t('input.searching') : t('input.scanner')}
            </span>
          </button>
        </div>

        {/* Analyze Button */}
        <div className="mx-4 mt-5">
          <button
            onClick={handleAnalyze}
            disabled={!text.trim() || isAnalyzing}
            className={clsx(
              "w-full h-14 rounded-2xl flex items-center justify-center space-x-2 transition-all",
              text.trim() && !isAnalyzing ? "bg-primary shadow-md active:scale-95 text-white" : "bg-border-main text-[#AAAAAA]"
            )}
          >
            {!isAnalyzing && <Search size={18} />}
            <span className="font-sans font-semibold text-[16px]">
              {isAnalyzing ? progressText : t('input.analyze')}
            </span>
          </button>
        </div>
      </div>
      
      <ScannerModal 
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleScan}
        onError={() => {
          setIsScannerOpen(false);
          addToast(t('input.noCameraAccess'), "error");
        }}
      />

      <PhotoScannerModal 
        isOpen={isPhotoScannerOpen}
        onClose={() => setIsPhotoScannerOpen(false)}
        onRecognized={handlePhotoRecognized}
        intent={scannerIntent}
        onCameraError={() => {
          setIsPhotoScannerOpen(false);
          addToast(t('input.noCameraAccess'), "error");
        }}
      />

      {/* Action Sheet */}
      <AnimatePresence>
        {isActionSheetOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsActionSheetOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] pb-safe px-4 pt-2"
            >
              <div className="w-10 h-1 bg-border-main rounded-full mx-auto mb-4" />
              
              <div className="space-y-2 mb-4">
                <button 
                  onClick={() => startPhotoScanner('front')}
                  className="w-full bg-surface border border-border-main rounded-2xl p-4 flex items-center text-left active:bg-surface-secondary transition-colors"
                >
                  <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center mr-4 shrink-0">
                    <ScanLine size={24} className="text-indigo-500" />
                  </div>
                  <div>
                    <h4 className="font-sans font-semibold text-[16px] text-text-primary">{t('input.scanFront')}</h4>
                    <p className="font-sans text-[13px] text-text-secondary">{t('input.scanFrontSub')}</p>
                  </div>
                </button>

                <button 
                  onClick={() => startPhotoScanner('inci')}
                  className="w-full bg-surface border border-border-main rounded-2xl p-4 flex items-center text-left active:bg-surface-secondary transition-colors"
                >
                  <div className="w-12 h-12 bg-primary-light rounded-xl flex items-center justify-center mr-4 shrink-0">
                    <Camera size={24} className="text-primary" />
                  </div>
                  <div>
                    <h4 className="font-sans font-semibold text-[16px] text-text-primary">{t('input.actionPhoto')}</h4>
                    <p className="font-sans text-[13px] text-text-secondary">{t('input.actionPhotoSub')}</p>
                  </div>
                </button>

                <button 
                  onClick={startGalleryScanner}
                  className="w-full bg-surface border border-border-main rounded-2xl p-4 flex items-center text-left active:bg-surface-secondary transition-colors"
                >
                  <div className="w-12 h-12 bg-surface-secondary rounded-xl flex items-center justify-center mr-4 shrink-0">
                    <ImageIcon size={24} className="text-text-primary" />
                  </div>
                  <div>
                    <h4 className="font-sans font-semibold text-[16px] text-text-primary">{t('input.actionGallery')}</h4>
                    <p className="font-sans text-[13px] text-text-secondary">{t('input.actionGallerySub')}</p>
                  </div>
                </button>

                <button 
                  onClick={startBarcodeScanner}
                  className="w-full bg-surface border border-border-main rounded-2xl p-4 flex items-center text-left active:bg-surface-secondary transition-colors"
                >
                  <div className="w-12 h-12 bg-surface-secondary rounded-xl flex items-center justify-center mr-4 shrink-0">
                    <div className="w-6 h-4 border-y-2 border-text-secondary flex justify-between px-0.5">
                      <div className="w-[1px] h-full bg-text-secondary" />
                      <div className="w-[2px] h-full bg-text-secondary" />
                      <div className="w-[1px] h-full bg-text-secondary" />
                    </div>
                  </div>
                  <div>
                    <h4 className="font-sans font-semibold text-[16px] text-text-primary">{t('input.actionBarcode')}</h4>
                    <p className="font-sans text-[13px] text-text-secondary">{t('input.actionBarcodeSub')}</p>
                  </div>
                </button>
              </div>

              <button 
                onClick={() => setIsActionSheetOpen(false)}
                className="w-full h-14 bg-surface-secondary rounded-2xl font-sans font-semibold text-[16px] text-text-primary mb-6 active:opacity-70"
              >
                {t('input.cancel')}
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      
      <input 
        type="file" 
        accept="image/*" 
        ref={galleryInputRef} 
        onChange={handleGalleryUpload} 
        className="hidden" 
      />
    </div>
  );
}
