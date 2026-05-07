import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { SpiritChatMessage } from '../../types';
import { SpiritIcon } from './SpiritIcon';
import { TypingIndicator } from './TypingIndicator';
import { Bookmark, Share2, Copy, Check } from 'lucide-react';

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
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleBookmark = () => {
    setBookmarked(!bookmarked);
    onBookmark?.(message.content);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Спирит — ответ',
          text: message.content,
        });
      } catch {
        // User cancelled
      }
    } else {
      handleCopy();
    }
  };

  // Format content with sections if it's from assistant
  const formatContent = (content: string) => {
    if (isUser) return content;
    
    // Split by common section headers
    const sections = content.split(/\n(?=Действие:|Показания:|Противопоказания:|Совместимость:|Концентрации:|Альтернативы:|Совет:)/);
    
    if (sections.length <= 1) return content;
    
    return sections.map((section, idx) => {
      const headerMatch = section.match(/^(Действие|Показания|Противопоказания|Совместимость|Концентрации|Альтернативы|Совет):/);
      if (headerMatch && idx > 0) {
        const [header, ...rest] = section.split(':');
        return (
          <div key={idx} className="mt-2">
            <span className="font-semibold text-primary-dark">{header}:</span>
            <span className="text-text-primary">{rest.join(':')}</span>
          </div>
        );
      }
      return <span key={idx}>{section}</span>;
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}
    >
      <div className={`max-w-[85%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        {/* Avatar row for Spirit */}
        {!isUser && !isTyping && (
          <div className="flex items-center gap-2 mb-1">
            <SpiritIcon state="idle" size={20} />
            <span className="text-[11px] text-text-tertiary font-medium">Спирит</span>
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

        {/* Action buttons for Spirit messages */}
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
