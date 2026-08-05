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

  // ── Lightweight markdown renderer (no external lib) ──────────────────────────
  // Supports: **bold**, *italic*, [label](app://route) deep links, and simple
  // pipe tables. Everything else renders as plain text (whitespace preserved).

  const renderInline = (text: string): React.ReactNode => {
    if (!text) return text;
    const nodes: React.ReactNode[] = [];
    const re = /(\[[^\]]+\]\(app:\/\/[^)]*\))|(\*\*[^*]+\*\*)|(\*[^*]+\*)/g;
    let lastIndex = 0;
    let k = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
      const token = match[0];
      if (token.startsWith('[')) {
        const linkMatch = token.match(/\[([^\]]+)\]\((app:\/\/[^)]*)\)/);
        if (linkMatch) {
          const [, label, url] = linkMatch;
          nodes.push(
            <button
              key={`l${k++}`}
              onClick={() => handleDeepLink(url)}
              className="inline-flex items-center gap-1 text-primary font-bold underline decoration-primary/30 underline-offset-4 hover:decoration-primary transition-all mx-1"
            >
              {label}
              <ExternalLink size={12} className="opacity-60" />
            </button>,
          );
        } else {
          nodes.push(token);
        }
      } else if (token.startsWith('**')) {
        nodes.push(
          <strong key={`b${k++}`} className="font-semibold">{token.slice(2, -2)}</strong>,
        );
      } else {
        nodes.push(<em key={`i${k++}`}>{token.slice(1, -1)}</em>);
      }
      lastIndex = re.lastIndex;
    }
    if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
    return nodes;
  };

  const renderTable = (tableLines: string[], key: number): React.ReactNode => {
    const rows = tableLines
      .map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
      .filter(cells => !cells.every(c => /^:?-{2,}:?$/.test(c))); // drop |----| separators
    if (rows.length === 0) return null;
    return (
      <div key={key} className="my-2 overflow-x-auto whitespace-normal">
        <table className="w-full text-[13px] border-collapse">
          <tbody>
            {rows.map((cells, ri) => (
              <tr key={ri} className={ri === 0 ? 'border-b border-border-main' : ''}>
                {cells.map((c, ci) =>
                  ri === 0 ? (
                    <th key={ci} className="text-left font-semibold py-1 pr-3 align-top">
                      {renderInline(c)}
                    </th>
                  ) : (
                    <td key={ci} className="py-1 pr-3 align-top text-text-secondary">
                      {renderInline(c)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const formatContent = (content: string) => {
    if (isUser) return content;

    const lines = content.split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;
    let key = 0;
    while (i < lines.length) {
      if (lines[i].trimStart().startsWith('|')) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trimStart().startsWith('|')) {
          tableLines.push(lines[i]);
          i++;
        }
        const table = renderTable(tableLines, key++);
        if (table) blocks.push(table);
      } else if (lines[i].trim() === '---') {
        blocks.push(<hr key={key++} className="my-2 border-border-main" />);
        i++;
      } else {
        const line = lines[i];
        blocks.push(
          line.trim() === '' ? (
            <div key={key++} className="h-2" />
          ) : (
            <div key={key++}>{renderInline(line)}</div>
          ),
        );
        i++;
      }
    }
    return <>{blocks}</>;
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
