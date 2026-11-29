export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface ProfileInput {
  username?: string | null;
  full_name?: string | null;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  preferred_language?: string | null;
}

const ALLOWED_LANGUAGES = new Set([
  'en',
  'bn',
  'hi',
  'ur',
  'ar',
  'es',
  'fr',
  'de',
  'pt',
  'tl',
  'id',
  'ja',
  'ko',
  'zh'
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateEmail(email: unknown): ValidationResult {
  const cleaned = normalizeText(email).toLowerCase();
  if (!cleaned) {
    return { valid: false, error: 'Email address is required.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(cleaned)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  return { valid: true };
}

export function validatePassword(password: unknown): ValidationResult {
  if (typeof password !== 'string' || password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters long.'
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      error: 'Password is too long.'
    };
  }
  return { valid: true };
}

export function validateUsername(username: unknown): ValidationResult {
  const cleaned = normalizeText(username);
  if (!cleaned) {
    return { valid: true }; // Optional when empty
  }
  if (!USERNAME_REGEX.test(cleaned)) {
    return {
      valid: false,
      error:
        'Username must be 3–24 characters using letters, numbers, or underscores (_).'
    };
  }
  return { valid: true };
}

export function validateDisplayName(name: unknown): ValidationResult {
  const cleaned = normalizeText(name);
  if (!cleaned) {
    return { valid: false, error: 'Display name cannot be empty.' };
  }
  if (cleaned.length < 2 || cleaned.length > 60) {
    return {
      valid: false,
      error: 'Display name must be between 2 and 60 characters.'
    };
  }
  return { valid: true };
}

export function validateBio(bio: unknown): ValidationResult {
  if (bio === null || bio === undefined) {
    return { valid: true };
  }
  if (typeof bio !== 'string') {
    return { valid: false, error: 'Bio must be text.' };
  }
  if (bio.trim().length > 240) {
    return {
      valid: false,
      error: 'Bio must be 240 characters or fewer.'
    };
  }
  return { valid: true };
}

export function validateAvatarUrl(url: unknown): ValidationResult {
  const cleaned = normalizeText(url);
  if (!cleaned) {
    return { valid: true };
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        error: 'Avatar URL must use http or https.'
      };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: 'Please enter a valid avatar URL.' };
  }
}

export function validateLanguageCode(lang: unknown): ValidationResult {
  const cleaned = normalizeText(lang).toLowerCase().split('-')[0];
  if (!cleaned || !ALLOWED_LANGUAGES.has(cleaned)) {
    return { valid: false, error: 'Unsupported language selected.' };
  }
  return { valid: true };
}

export function validateProfileInput(input: ProfileInput): ValidationResult {
  if (input.username !== undefined) {
    const res = validateUsername(input.username);
    if (!res.valid) return res;
  }

  const nameToCheck = input.display_name ?? input.full_name;
  if (nameToCheck !== undefined) {
    const res = validateDisplayName(nameToCheck);
    if (!res.valid) return res;
  }

  if (input.bio !== undefined) {
    const res = validateBio(input.bio);
    if (!res.valid) return res;
  }

  if (input.avatar_url !== undefined) {
    const res = validateAvatarUrl(input.avatar_url);
    if (!res.valid) return res;
  }

  if (input.preferred_language !== undefined && input.preferred_language) {
    const res = validateLanguageCode(input.preferred_language);
    if (!res.valid) return res;
  }

  return { valid: true };
}

export function validateMessageContent(content: unknown): ValidationResult {
  const cleaned = normalizeText(content);
  if (!cleaned) {
    return { valid: false, error: 'Message cannot be empty.' };
  }
  if (cleaned.length > 4500) {
    return {
      valid: false,
      error: 'Message cannot exceed 4,500 characters.'
    };
  }
  return { valid: true };
}

export function sanitizeMessageInput(content: string): string {
  return content.replace(/\u0000/g, '').trim();
}
