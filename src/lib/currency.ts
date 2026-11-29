import i18n from './i18n';

/**
 * Get currency code based on current language
 */
export function getCurrencyCode(): string {
  const currentLang = i18n.language || 'en';
  switch (currentLang) {
    case 'az':
      return 'AZN'; // Azerbaijani Manat
    case 'en':
    default:
      return 'USD'; // US Dollar
  }
}

/**
 * Get locale string based on current language
 */
export function getLocale(): string {
  const currentLang = i18n.language || 'en';
  switch (currentLang) {
    case 'az':
      return 'az-AZ'; // Azerbaijani locale
    case 'en':
    default:
      return 'en-US'; // English locale
  }
}

/**
 * Format a number as currency based on current language
 */
export function formatCurrency(value: number): string {
  return new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: getCurrencyCode(),
  }).format(value);
}

/**
 * Get currency symbol for Excel formatting
 */
export function getCurrencySymbol(): string {
  const currencyCode = getCurrencyCode();
  switch (currencyCode) {
    case 'AZN':
      return '₼'; // Azerbaijani Manat symbol
    case 'USD':
    default:
      return '$'; // US Dollar symbol
  }
}

