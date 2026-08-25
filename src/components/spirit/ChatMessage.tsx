import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router';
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

export const ChatMessage: React.FC<ChatMessageProps> = ({ message, isTyping, onBookmark }) => {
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
              className="text-primary decoration-primary/30 hover:decoration-primary mx-1 inline-flex items-center gap-1 font-bold underline underline-offset-4 transition-all"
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
          <strong key={`b${k++}`} className="font-semibold">
            {token.slice(2, -2)}
          </strong>,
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
      .map((l) =>
        l
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim()),
      )
      .filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c))); // drop |----| separators
    if (rows.length === 0) return null;
    return (
      <div key={key} className="my-2 overflow-x-auto whitespace-normal">
        <table className="w-full border-collapse text-[13px]">
          <tbody>
            {rows.map((cells, ri) => (
              <tr key={ri} className={ri === 0 ? 'border-border-main border-b' : ''}>
                {cells.map((c, ci) =>
                  ri === 0 ? (
                    <th key={ci} className="py-1 pr-3 text-left align-top font-semibold">
                      {renderInline(c)}
                    </th>
                  ) : (
                    <td key={ci} className="text-text-secondary py-1 pr-3 align-top">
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
        blocks.push(<hr key={key++} className="border-border-main my-2" />);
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
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}
    >
      <div className={`max-w-[85%] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
        {/* Avatar row for Expert */}
        {!isUser && !isTyping && (
          <div className="mb-1 flex items-center gap-2">
            <SpiritIcon state="idle" size={20} />
            <span className="text-text-tertiary text-[11px] font-medium">
              {t('expert.chatTitle')}
            </span>
            {message.source === 'fallback' && (
              <span className="rounded-full border border-amber-100 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                {t('expert.localModeBadge') ?? t('expert.chatSubtitle')}
              </span>
            )}
          </div>
        )}

        {/* Message bubble */}
        <div
          className={`rounded-2xl px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-primary rounded-br-md text-white'
              : 'bg-surface border-border-main text-text-primary rounded-bl-md border'
          } ${isTyping ? 'min-w-20' : ''} `}
        >
          {isTyping ? <TypingIndicator /> : formatContent(message.content)}
        </div>

        {/* Action buttons for Expert messages */}
        {!isUser && !isTyping && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-1.5 ml-1 flex items-center gap-1"
          >
            <button
              onClick={handleBookmark}
              className={`rounded-lg p-1.5 transition-colors ${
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
              className="hover:bg-surface-secondary text-text-tertiary rounded-lg p-1.5 transition-colors"
              title="Копировать"
            >
              {copied ? <Check size={14} className="text-status-good" /> : <Copy size={14} />}
            </button>
            <button
              onClick={handleShare}
              className="hover:bg-surface-secondary text-text-tertiary rounded-lg p-1.5 transition-colors"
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
