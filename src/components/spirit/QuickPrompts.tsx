import React from 'react';
import { motion } from 'framer-motion';

interface QuickPrompt {
  id: string;
  label: string;
  icon: string;
}

interface QuickPromptsProps {
  onSelect: (prompt: string) => void;
  skinType?: string;
}

const SKIN_TYPE_GENITIVE: Record<string, string> = {
  oily: 'жирной',
  dry: 'сухой',
  sensitive: 'чувствительной',
  combination: 'комбинированной',
  normal: 'нормальной',
};

export const QuickPrompts: React.FC<QuickPromptsProps> = ({
  onSelect,
  skinType,
}) => {
  const skinLabel = (skinType && SKIN_TYPE_GENITIVE[skinType]) ?? 'вашей';
  const prompts: QuickPrompt[] = [
    { id: '1', label: 'Ниацинамид — что это?', icon: '💧' },
    { id: '2', label: 'Совместимость компонентов', icon: '🧪' },
    { id: '3', label: `Для ${skinLabel} кожи`, icon: '✨' },
    { id: '4', label: 'Безопасно при беременности?', icon: '🤰' },
  ];

  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {prompts.map((prompt, index) => (
        <motion.button
          key={prompt.id}
          onClick={() => onSelect(prompt.label)}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1, duration: 0.2 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="px-3 py-2 rounded-xl bg-surface-secondary border border-border-light 
                     text-[12px] text-text-primary hover:bg-primary-light hover:border-primary/30
                     transition-colors duration-200 flex items-center gap-1.5"
        >
          <span>{prompt.icon}</span>
          <span className="truncate max-w-[140px]">{prompt.label}</span>
        </motion.button>
      ))}
    </div>
  );
};

export default QuickPrompts;
