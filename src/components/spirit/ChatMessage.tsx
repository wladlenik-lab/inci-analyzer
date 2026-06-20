import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { SpiritChatMessage } from '../../types';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { SpiritIcon } from './SpiritIcon';
import { TypingIndicator } from './TypingIndicator';
import { Bookmark, Share2, Copy, Check, ExternalLink } from 'lucide-react';

interface ChatMessageProps {
  message: SpiritChatMessage;
  isTyping?: boolean;
  onBookmark?: (content: string) => void;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ 
  message, 
  isTyping,
  onBookmark 
}) => {
  const isUser = message.role === 'user';
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
    } catch {
      /* Clipboard write failed silently — non-critical */
    }
  };

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const handleBookmark = () => {
    setBookmarked(!bookmarked);
    onBookmark?.(message.content);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'INCI Expert — ответ',
          text: message.content,
        });
      } catch {
        // User cancelled
      }
    } else {
      handleCopy();
    }
  };

  const handleDeepLink = (url: string) => {
    if (url.startsWith('app://')) {
      const path = url.replace('app://', '/');
      navigate(path);
    } else if (url.startsWith('http')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Format content with sections and deep links
  const formatContent = (content: string) => {
    if (isUser) return content;
    
    // 1. Handle Deep Links [label](app://route)
    const parts = content.split(/(\[.*?\]\(app:\/\/.*?\))/g);
    
    const renderedParts = parts.map((part, i) => {
      const linkMatch = part.match(/\[(.*?)\]\((app:\/\/.*?)\)/);
      if (linkMatch) {
        const [, label, url] = linkMatch;
        return (
          <button
            key={i}
            onClick={() => handleDeepLink(url)}
            className="inline-flex items-center gap-1 text-primary font-bold underline decoration-primary/30 underline-offset-4 hover:decoration-primary transition-all mx-1"
          >
            {label}
            <ExternalLink size={12} className="opacity-60" />
          </button>
        );
      }
      return part;
    });

    // 2. Handle Sections (Действие: и т.д.)
    const contentWithLinks = renderedParts.map((part, i) => {
      if (typeof part !== 'string') return part;
      
      const sections = part.split(/\n(?=Действие:|Показания:|Противопоказания:|Совместимость:|Концентрации:|Альтернативы:|Совет:)/);
      
      if (sections.length <= 1) return <span key={i}>{part}</span>;
      
      return sections.map((section, idx) => {
        const headerMatch = section.match(/^(Действие|Показания|Противопоказания|Совместимость|Концентрации|Альтернативы|Совет):/);
        if (headerMatch && idx > 0) {
          const [header, ...rest] = section.split(':');
          return (
            <div key={`${i}-${idx}`} className="mt-2">
              <span className="font-semibold text-primary-dark">{header}:</span>
              <span className="text-text-primary">{rest.join(':')}</span>
            </div>
          );
        }
        return <span key={`${i}-${idx}`}>{section}</span>;
      });
    });

    return contentWithLinks;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}
    >
      <div className={`max-w-[85%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        {/* Avatar row for Expert */}
        {!isUser && !isTyping && (
          <div className="flex items-center gap-2 mb-1">
            <SpiritIcon state="idle" size={20} />
            <span className="text-[11px] text-text-tertiary font-medium">{t('expert.chatTitle')}</span>
            {message.source === 'fallback' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100">
                {t('expert.localModeBadge') ?? t('expert.chatSubtitle')}
              </span>
            )}
          </div>
        )}

        {/* Message bubble */}
        <div
          className={`rounded-2xl px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap
            ${isUser 
              ? 'bg-primary text-white rounded-br-md' 
              : 'bg-surface border border-border-main text-text-primary rounded-bl-md'
            }
            ${isTyping ? 'min-w-[80px]' : ''}
          `}
        >
          {isTyping ? (
            <TypingIndicator />
          ) : (
            formatContent(message.content)
          )}
        </div>

        {/* Action buttons for Expert messages */}
        {!isUser && !isTyping && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex items-center gap-1 mt-1.5 ml-1"
          >
            <button
              onClick={handleBookmark}
              className={`p-1.5 rounded-lg transition-colors ${
                bookmarked 
                  ? 'bg-primary-light text-primary' 
                  : 'hover:bg-surface-secondary text-text-tertiary'
              }`}
              title="Сохранить"
            >
              <Bookmark size={14} fill={bookmarked ? 'currentColor' : 'none'} />
            </button>
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg hover:bg-surface-secondary text-text-tertiary transition-colors"
              title="Копировать"
            >
              {copied ? <Check size={14} className="text-status-good" /> : <Copy size={14} />}
            </button>
            <button
              onClick={handleShare}
              className="p-1.5 rounded-lg hover:bg-surface-secondary text-text-tertiary transition-colors"
              title="Поделиться"
            >
              <Share2 size={14} />
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};

export default ChatMessage;
