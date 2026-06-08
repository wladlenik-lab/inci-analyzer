// =============================================================================
// Utility Functions - Enterprise-grade Implementation
// =============================================================================

import type { User } from '../types';

// =============================================================================
// Validation Functions
// =============================================================================

export const validateEmail = (email: string): boolean => {
  if (!email || typeof email !== 'string') return false;
  
  // Length validation for DoS prevention
  if (email.length > 254) return false;
  
  // RFC 5322 compliant email regex
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  
  return emailRegex.test(email.toLowerCase().trim());
};

export const validatePassword = (password: string): {
  isValid: boolean;
  errors: string[];
  strength: 'weak' | 'medium' | 'strong';
  score: number;
} => {
  const errors: string[] = [];
  let score = 0;
  
  if (!password || typeof password !== 'string') {
    errors.push('Пароль обязателен');
    return { isValid: false, errors, strength: 'weak', score: 0 };
  }
  
  // Length validation
  if (password.length < 8) {
    errors.push('Пароль должен содержать минимум 8 символов');
  } else if (password.length >= 12) {
    score += 2;
  } else {
    score += 1;
  }
  
  // Character variety checks
  const checks = [
    { regex: /[A-Z]/, name: 'заглавную букву', points: 1 },
    { regex: /[a-z]/, name: 'строчную букву', points: 1 },
    { regex: /\d/, name: 'цифру', points: 1 },
    { regex: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/, name: 'специальный символ', points: 2 },
  ];
  
  checks.forEach(({ regex, name, points }) => {
    if (!regex.test(password)) {
      errors.push(`Пароль должен содержать хотя бы один ${name}`);
    } else {
      score += points;
    }
  });
  
  // Common passwords check
  const commonPasswords = [
    'password', '12345678', 'qwerty123', 'admin123', 'letmein',
    'welcome', 'monkey', 'dragon', 'master', 'sunshine'
  ];
  
  if (commonPasswords.some(common => password.toLowerCase().includes(common))) {
    errors.push('Пароль слишком распространенный');
    score = Math.max(0, score - 3);
  }
  
  // Entropy calculation
  const uniqueChars = new Set(password).size;
  const entropy = password.length * Math.log2(uniqueChars);
  score += Math.min(3, Math.floor(entropy / 10));
  
  // Determine strength
  let strength: 'weak' | 'medium' | 'strong' = 'weak';
  if (score >= 8) strength = 'strong';
  else if (score >= 5) strength = 'medium';
  
  return {
    isValid: errors.length === 0,
    errors,
    strength,
    score: Math.min(10, score)
  };
};

export const validatePhoneNumber = (phone: string): boolean => {
  if (!phone || typeof phone !== 'string') return false;
  
  // Remove all characters except digits and plus
  const cleaned = phone.replace(/[^\d+]/g, '');
  
  // International phone number format
  const phoneRegex = /^\+?\d{10,15}$/;
  return phoneRegex.test(cleaned);
};

/**
 * Generates a random UUID fallback if crypto.randomUUID is not available.
 */
export const genSafeUUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11) + '-' + Math.random().toString(36).substring(2, 11);
};


export const validateUrl = (url: string): boolean => {
  if (!url || typeof url !== 'string') return false;
  
  try {
    const parsed = new URL(url);
    
    // Only allow http and https protocols
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }
    
    // Prevent javascript: protocol
    if (parsed.protocol === 'javascript:') {
      return false;
    }
    
    return true;
  } catch {
    return false;
  }
};

export const validateUser = (user: User): { isValid: boolean; errors: string[] } => {
  const errors: string[] = [];

  // Required fields
  if (!user.id || typeof user.id !== 'number') {
    errors.push('ID пользователя обязателен');
  }

  if (!user.email || !validateEmail(user.email)) {
    errors.push('Неверный формат email');
  }

  // Validate profile fields
  const profile = user.profile;
  if (profile.firstName && (profile.firstName.length < 2 || profile.firstName.length > 100)) {
    errors.push('Имя должно содержать от 2 до 100 символов');
  }

  // Validate skin type
  const validSkinTypes = ['oily', 'dry', 'normal', 'combination', 'sensitive'];
  if (!validSkinTypes.includes(profile.skinType)) {
    errors.push('Неверный тип кожи');
  }

  // Validate sensitivity
  const validSensitivity = ['low', 'medium', 'high'];
  if (!validSensitivity.includes(profile.sensitivity)) {
    errors.push('Неверный уровень чувствительности');
  }

  // Validate concerns
  const validConcerns = ['acne', 'aging', 'pigmentation', 'sensitivity', 'dryness', 'oiliness'];
  if (profile.concerns.some(concern => !validConcerns.includes(concern))) {
    errors.push('Неверный список проблем с кожей');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

export const validateFile = (file: File, allowedTypes: string[], maxSize: number): {
  isValid: boolean;
  errors: string[];
} => {
  const errors: string[] = [];
  
  if (!file) {
    errors.push('Файл обязателен');
    return { isValid: false, errors };
  }
  
  // File type validation
  if (!allowedTypes.includes(file.type)) {
    errors.push(`Неподдерживаемый тип файла: ${file.type}`);
  }
  
  // File size validation
  if (file.size > maxSize) {
    const maxSizeMB = Math.round(maxSize / (1024 * 1024) * 100) / 100;
    errors.push(`Размер файла превышает ${maxSizeMB}MB`);
  }
  
  // File name validation
  if (/[<>:"|?*]/.test(file.name)) {
    errors.push('Имя файла содержит недопустимые символы');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
};

// =============================================================================
// Sanitization Functions
// =============================================================================

export const sanitizeString = (str: string, maxLength: number = 1000): string => {
  if (!str || typeof str !== 'string') return '';
  
  return str
    .slice(0, maxLength)
    .replace(/[<>]/g, '') // Remove HTML tags
    .replace(/javascript:/gi, '') // Remove JS protocols
    .replace(/on\w+=/gi, '') // Remove event handlers
    .replace(/data:/gi, '') // Remove data URLs
    .replace(/vbscript:/gi, '') // Remove VBScript
    .trim();
};

export const sanitizeHtml = (html: string): string => {
  if (!html || typeof html !== 'string') return '';
  
  // Basic HTML sanitization
  return html
    .replace(/<script[^>]*>.*?<\/script>/gi, '') // Remove scripts
    .replace(/<iframe[^>]*>.*?<\/iframe>/gi, '') // Remove iframes
    .replace(/<object[^>]*>.*?<\/object>/gi, '') // Remove objects
    .replace(/on\w+="[^"]*"/gi, '') // Remove event handlers
    .replace(/javascript:/gi, '') // Remove JS protocols
    .trim();
};

export const sanitizeFilename = (filename: string): string => {
  if (!filename || typeof filename !== 'string') return '';
  
  return filename
    .replace(/[<>:"|?*\\\/]/g, '') // Remove invalid characters
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .toLowerCase()
    .slice(0, 255); // Limit length
};

// =============================================================================
// Formatting Functions
// =============================================================================

export const formatDate = (
  date: string | Date, 
  format: 'short' | 'long' | 'time' | 'datetime' | 'relative' = 'short'
): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  
  if (isNaN(dateObj.getTime())) {
    return 'Неверная дата';
  }
  
  switch (format) {
    case 'short':
      return dateObj.toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
      
    case 'long':
      return dateObj.toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      
    case 'time':
      return dateObj.toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit'
      });
      
    case 'datetime':
      return dateObj.toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      
    case 'relative':
      return formatRelativeTime(dateObj);
      
    default:
      return dateObj.toLocaleDateString('ru-RU');
  }
};

export const formatRelativeTime = (date: string | Date): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - dateObj.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);
  
  if (diffSeconds < 60) {
    return 'только что';
  } else if (diffMinutes < 60) {
    return `${diffMinutes} ${getPluralForm(diffMinutes, 'минуту', 'минуты', 'минут')} назад`;
  } else if (diffHours < 24) {
    return `${diffHours} ${getPluralForm(diffHours, 'час', 'часа', 'часов')} назад`;
  } else if (diffDays < 7) {
    return `${diffDays} ${getPluralForm(diffDays, 'день', 'дня', 'дней')} назад`;
  } else if (diffWeeks < 4) {
    return `${diffWeeks} ${getPluralForm(diffWeeks, 'неделю', 'недели', 'недель')} назад`;
  } else if (diffMonths < 12) {
    return `${diffMonths} ${getPluralForm(diffMonths, 'месяц', 'месяца', 'месяцев')} назад`;
  } else {
    return `${diffYears} ${getPluralForm(diffYears, 'год', 'года', 'лет')} назад`;
  }
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const formatCurrency = (
  amount: number, 
  currency: string = 'RUB', 
  locale: string = 'ru-RU'
): string => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
};

export const formatNumber = (
  number: number, 
  options: Intl.NumberFormatOptions = {}
): string => {
  return new Intl.NumberFormat('ru-RU', options).format(number);
};

// =============================================================================
// String Utilities
// =============================================================================

export const truncateText = (text: string, maxLength: number, suffix: string = '...'): string => {
  if (!text || typeof text !== 'string') return '';
  
  if (text.length <= maxLength) return text;
  
  return text.slice(0, maxLength - suffix.length) + suffix;
};

export const capitalizeFirst = (text: string): string => {
  if (!text || typeof text !== 'string') return '';
  
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
};

export const slugify = (text: string): string => {
  if (!text || typeof text !== 'string') return '';
  
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '') // Remove non-word chars except spaces and hyphens
    .replace(/[\s_-]+/g, '-') // Replace spaces and hyphens with single hyphen
    .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
};

export const generateId = (length: number = 8): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return result;
};

export const generateUUID = (): string => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for very old browsers (not cryptographically secure)
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

export const getInitials = (name: string, maxInitials: number = 2): string => {
  if (!name || typeof name !== 'string') return '';
  
  const words = name.trim().split(/\s+/);
  const initials = words
    .slice(0, maxInitials)
    .map(word => word.charAt(0).toUpperCase())
    .join('');
  
  return initials || 'U';
};

export const getPluralForm = (number: number, one: string, two: string, five: string): string => {
  const lastDigit = number % 10;
  const lastTwoDigits = number % 100;
  
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) {
    return five;
  }
  
  if (lastDigit === 1) {
    return one;
  }
  
  if (lastDigit >= 2 && lastDigit <= 4) {
    return two;
  }
  
  return five;
};

// =============================================================================
// Array and Object Utilities
// =============================================================================

export const groupBy = <T, K extends keyof any>(
  array: T[],
  key: (item: T) => K
): Record<K, T[]> => {
  return array.reduce((groups, item) => {
    const groupKey = key(item);
    if (!groups[groupKey]) {
      groups[groupKey] = [];
    }
    groups[groupKey].push(item);
    return groups;
  }, {} as Record<K, T[]>);
};

export const sortBy = <T>(
  array: T[],
  key: keyof T | ((item: T) => any),
  direction: 'asc' | 'desc' = 'asc'
): T[] => {
  const sorted = [...array].sort((a, b) => {
    const aVal = typeof key === 'function' ? key(a) : a[key as keyof T];
    const bVal = typeof key === 'function' ? key(b) : b[key as keyof T];
    
    if (aVal < bVal) return direction === 'asc' ? -1 : 1;
    if (aVal > bVal) return direction === 'asc' ? 1 : -1;
    return 0;
  });
  
  return sorted;
};

export const unique = <T>(array: T[]): T[] => {
  return [...new Set(array)];
};

export const uniqueBy = <T, K extends keyof T>(
  array: T[],
  key: K
): T[] => {
  const seen = new Set();
  return array.filter(item => {
    const value = item[key];
    if (seen.has(value)) {
      return false;
    }
    seen.add(value);
    return true;
  });
};

export const chunk = <T>(array: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
};

export const flatten = <T>(array: (T | T[])[]): T[] => {
  return array.reduce<T[]>((flat, item) => {
    return flat.concat(Array.isArray(item) ? item : [item]);
  }, []);
};

export const removeEmpty = <T extends Record<string, any>>(obj: T): Partial<T> => {
  const result: Partial<T> = {};
  
  Object.entries(obj).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      result[key as keyof T] = value;
    }
  });
  
  return result;
};

export const pick = <T extends Record<string, any>, K extends keyof T>(
  obj: T,
  keys: K[]
): Pick<T, K> => {
  const result = {} as Pick<T, K>;
  
  keys.forEach(key => {
    if (key in obj) {
      result[key] = obj[key];
    }
  });
  
  return result;
};

export const omit = <T extends Record<string, any>, K extends keyof T>(
  obj: T,
  keys: K[]
): Omit<T, K> => {
  const result = { ...obj };
  
  keys.forEach(key => {
    delete result[key];
  });
  
  return result;
};

// =============================================================================
// Storage Utilities
// =============================================================================

export const storage = {
  get: <T>(key: string, defaultValue?: T): T | null => {
    try {
      const item = localStorage.getItem(key);
      if (!item) return defaultValue || null;
      
      // Try to parse as JSON first
      try {
        return JSON.parse(item);
      } catch {
        // If not JSON, return as string
        return item as any;
      }
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error reading from localStorage:', error);
      }
      return defaultValue || null;
    }
  },
  
  set: <T>(key: string, value: T): void => {
    try {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      localStorage.setItem(key, serialized);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error writing to localStorage:', error);
      }
    }
  },
  
  remove: (key: string): void => {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error removing from localStorage:', error);
      }
    }
  },
  
  clear: (): void => {
    try {
      localStorage.clear();
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('Error clearing localStorage:', error);
      }
    }
  },
  
  // Session storage wrapper
  session: {
    get: <T>(key: string, defaultValue?: T): T | null => {
      try {
        const item = sessionStorage.getItem(key);
        if (!item) return defaultValue || null;
        
        try {
          return JSON.parse(item);
        } catch {
          return item as any;
        }
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error('Error reading from sessionStorage:', error);
        }
        return defaultValue || null;
      }
    },
    
    set: <T>(key: string, value: T): void => {
      try {
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        sessionStorage.setItem(key, serialized);
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error('Error writing to sessionStorage:', error);
        }
      }
    },
    
    remove: (key: string): void => {
      try {
        sessionStorage.removeItem(key);
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error('Error removing from sessionStorage:', error);
        }
      }
    }
  }
};

// =============================================================================
// Async Utilities
// =============================================================================

export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout;
  
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean;
  
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
};

export const delay = (ms: number): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

export const retry = async <T>(
  fn: () => Promise<T>,
  maxAttempts: number = 3,
  delayMs: number = 1000
): Promise<T> => {
  let lastError: Error;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      if (attempt === maxAttempts) {
        break;
      }
      
      await delay(delayMs * attempt);
    }
  }
  
  throw lastError!;
};

// =============================================================================
// File Utilities
// =============================================================================

export const downloadFile = (url: string, filename: string): void => {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const readFileAsDataURL = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
};

export const createObjectURL = (blob: Blob): string => {
  return URL.createObjectURL(blob);
};

export const revokeObjectURL = (url: string): void => {
  URL.revokeObjectURL(url);
};

// =============================================================================
// Clipboard Utilities
// =============================================================================

export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      // Fallback for older browsers
      return fallbackCopy(text);
    }
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error('Error copying to clipboard:', error);
    }
    return false;
  }
};

const fallbackCopy = (text: string): boolean => {
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.left = '-999999px';
  textArea.style.top = '-999999px';
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  
  try {
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (error) {
    document.body.removeChild(textArea);
    return false;
  }
};

export const readFromClipboard = async (): Promise<string> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      return await navigator.clipboard.readText();
    } else {
      // Fallback for older browsers
      return fallbackPaste();
    }
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error('Error reading from clipboard:', error);
    }
    return '';
  }
};

const fallbackPaste = (): string => {
  const textArea = document.createElement('textarea');
  textArea.style.position = 'fixed';
  textArea.style.left = '-999999px';
  textArea.style.top = '-999999px';
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  
  try {
    const successful = document.execCommand('paste');
    const text = textArea.value;
    document.body.removeChild(textArea);
    return text;
  } catch (error) {
    document.body.removeChild(textArea);
    return '';
  }
};

// =============================================================================
// Browser Detection
// =============================================================================

export const isMobile = (): boolean => {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
};

export const isTablet = (): boolean => {
  return /iPad|Android(?!.*Mobile)|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) && !isMobile();
};

export const isDesktop = (): boolean => {
  return !isMobile() && !isTablet();
};

export const isSafari = (): boolean => {
  return /Safari/i.test(navigator.userAgent) && !/Chrome/i.test(navigator.userAgent);
};

export const isFirefox = (): boolean => {
  return /Firefox/i.test(navigator.userAgent);
};

export const isChrome = (): boolean => {
  return /Chrome/i.test(navigator.userAgent) && !/Edge|Edg/i.test(navigator.userAgent);
};

export const getBrowserInfo = () => {
  return {
    userAgent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform,
    cookieEnabled: navigator.cookieEnabled,
    onLine: navigator.onLine,
    isMobile: isMobile(),
    isTablet: isTablet(),
    isDesktop: isDesktop(),
    isSafari: isSafari(),
    isFirefox: isFirefox(),
    isChrome: isChrome()
  };
};

// =============================================================================
// Color Utilities
// =============================================================================

export const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
};

export const rgbToHex = (r: number, g: number, b: number): string => {
  return '#' + [r, g, b].map(x => {
    const hex = x.toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
};

export const getContrastColor = (hex: string): 'black' | 'white' => {
  const rgb = hexToRgb(hex);
  if (!rgb) return 'black';

  // Calculate relative luminance
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;

  return luminance > 0.5 ? 'black' : 'white';
};

export const getSafetyColor = (level: 'safe' | 'caution' | 'avoid'): string => {
  const colors = {
    safe: '#10B981',
    caution: '#F59E0B',
    avoid: '#EF4444'
  };
  return colors[level];
};

export const getRatingColor = (rating: number): string => {
  if (rating >= 8) return '#10B981'; // green
  if (rating >= 6) return '#F59E0B'; // yellow
  if (rating >= 4) return '#FB923C'; // orange
  return '#EF4444'; // red
};

export const lightenColor = (hex: string, percent: number): string => {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  
  const factor = percent / 100;
  const r = Math.min(255, Math.round(rgb.r + (255 - rgb.r) * factor));
  const g = Math.min(255, Math.round(rgb.g + (255 - rgb.g) * factor));
  const b = Math.min(255, Math.round(rgb.b + (255 - rgb.b) * factor));
  
  return rgbToHex(r, g, b);
};

export const darkenColor = (hex: string, percent: number): string => {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  
  const factor = percent / 100;
  const r = Math.max(0, Math.round(rgb.r * (1 - factor)));
  const g = Math.max(0, Math.round(rgb.g * (1 - factor)));
  const b = Math.max(0, Math.round(rgb.b * (1 - factor)));
  
  return rgbToHex(r, g, b);
};

// URL и параметры
export const getQueryParams = (): Record<string, string> => {
  const params = new URLSearchParams(window.location.search);
  const result: Record<string, string> = {};
  
  params.forEach((value, key) => {
    result[key] = value;
  });
  
  return result;
};

export const updateQueryParam = (key: string, value: string): void => {
  const url = new URL(window.location.href);
  url.searchParams.set(key, value);
  window.history.replaceState({}, '', url.toString());
};

// Уведомления
export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!('Notification' in window)) {
    return 'denied';
  }
  
  if (Notification.permission === 'default') {
    return await Notification.requestPermission();
  }
  
  return Notification.permission;
};

export const showNotification = (
  title: string,
  options?: NotificationOptions
): Notification | null => {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return null;
  }
  
  return new Notification(title, options);
};