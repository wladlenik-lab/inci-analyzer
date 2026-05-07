import React from 'react';
import { motion } from 'framer-motion';

export type SpiritState = 'idle' | 'active' | 'typing' | 'thinking' | 'offline';

interface SpiritIconProps {
  state?: SpiritState;
  size?: number;
  className?: string;
}

export const SpiritIcon: React.FC<SpiritIconProps> = ({ 
  state = 'idle', 
  size = 40,
  className = ''
}) => {
  const getGradient = () => {
    switch (state) {
      case 'active':
        return 'url(#activeGradient)';
      case 'typing':
      case 'thinking':
        return 'url(#typingGradient)';
      case 'offline':
        return '#9E9E9E';
      default:
        return 'url(#idleGradient)';
    }
  };

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      animate={{
        scale: state === 'typing' ? [1, 1.05, 1] : 1,
      }}
      transition={{
        duration: 1.2,
        repeat: state === 'typing' ? Infinity : 0,
        ease: "easeInOut"
      }}
    >
      <defs>
        <linearGradient id="idleGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C8A882" />
          <stop offset="100%" stopColor="#A6896A" />
        </linearGradient>
        <linearGradient id="activeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D4B896" />
          <stop offset="50%" stopColor="#C8A882" />
          <stop offset="100%" stopColor="#B89872" />
        </linearGradient>
        <linearGradient id="typingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E8D5C4" />
          <stop offset="50%" stopColor="#C8A882" />
          <stop offset="100%" stopColor="#A6896A" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
          <feMerge>
            <feMergeNode in="coloredBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>

      {/* Outer glow ring for active/typing states */}
      {(state === 'active' || state === 'typing') && (
        <motion.circle
          cx="20"
          cy="20"
          r="18"
          fill="none"
          stroke="#C8A882"
          strokeWidth="0.5"
          initial={{ opacity: 0.3 }}
          animate={{
            opacity: [0.3, 0.1, 0.3],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      )}

      {/* Main drop shape */}
      <motion.path
        d="M20 6C20 6 8 18 8 25C8 31.627 13.373 37 20 37C26.627 37 32 31.627 32 25C32 18 20 6 20 6Z"
        fill={getGradient()}
        filter={state === 'typing' ? 'url(#glow)' : undefined}
        animate={{
          y: state === 'thinking' ? [0, -2, 0] : 0,
        }}
        transition={{
          duration: 1.5,
          repeat: state === 'thinking' ? Infinity : 0,
          ease: "easeInOut"
        }}
      />

      {/* Inner highlight for 3D effect */}
      <ellipse
        cx="16"
        cy="18"
        rx="4"
        ry="6"
        fill="white"
        opacity="0.3"
      />

      {/* Small sparkle decorations */}
      {(state === 'active' || state === 'typing') && (
        <>
          <motion.path
            d="M26 10L27 12L29 13L27 14L26 16L25 14L23 13L25 12L26 10Z"
            fill="#F5EDE0"
            animate={{
              opacity: [0.6, 1, 0.6],
              scale: [1, 1.2, 1],
            }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0
            }}
          />
          <motion.path
            d="M12 14L13 15L14 16L13 17L12 18L11 17L10 16L11 15L12 14Z"
            fill="#F5EDE0"
            animate={{
              opacity: [0.4, 0.9, 0.4],
              scale: [1, 1.15, 1],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.5
            }}
          />
        </>
      )}
    </motion.svg>
  );
};

export default SpiritIcon;
