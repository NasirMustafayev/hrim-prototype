/**
 * Utility functions for generating avatars from text
 */

/**
 * Generates initials from a company name
 * @param name Company name
 * @returns Initials (e.g., "ACME Corp" -> "AC")
 */
export function getInitials(name: string): string {
  if (!name) return '?';
  
  // Remove common suffixes and words
  const cleaned = name
    .replace(/\b(Inc|LLC|Ltd|Corp|Corporation|Company|Co)\b/gi, '')
    .trim();
  
  // Split by spaces and get first letters
  const words = cleaned.split(/\s+/).filter(w => w.length > 0);
  
  if (words.length === 0) {
    // If no words, use first character
    return name.charAt(0).toUpperCase();
  }
  
  if (words.length === 1) {
    // Single word: use first two characters
    return words[0].substring(0, 2).toUpperCase();
  }
  
  // Multiple words: use first letter of first two words
  return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
}

/**
 * Generates a data URL for an SVG avatar with initials
 * @param name Company name
 * @param size Size of the avatar (default: 64)
 * @param bgColor Background color (default: primary color)
 * @param textColor Text color (default: white)
 * @returns Data URL for the SVG avatar
 */
export function generateAvatar(
  name: string,
  size: number = 64,
  bgColor: string = 'hsl(var(--primary))',
  textColor: string = 'hsl(var(--primary-foreground))'
): string {
  const initials = getInitials(name);
  
  // Create SVG
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" fill="${bgColor}" rx="${size / 4}"/>
      <text
        x="50%"
        y="50%"
        font-family="system-ui, -apple-system, sans-serif"
        font-size="${size * 0.4}"
        font-weight="600"
        fill="${textColor}"
        text-anchor="middle"
        dominant-baseline="central"
      >${initials}</text>
    </svg>
  `.trim();
  
  // Convert to data URL
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/**
 * Gets the avatar URL for a company, generating one if logo is not available
 * @param company Company object with name and optional logo
 * @returns Avatar URL (logo or generated avatar)
 */
export function getCompanyAvatar(company: { name: string; logo?: string | null }): string {
  if (company.logo) {
    // If logo is a relative path (starts with /files/ or /api/files/), ensure it has the full API URL
    if (company.logo.startsWith('/files/')) {
      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
      return `${apiBaseUrl}${company.logo}`;
    }
    // Legacy support: if it starts with /api/files/, remove the /api part
    if (company.logo.startsWith('/api/files/')) {
      const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
      return `${apiBaseUrl}${company.logo.replace('/api/files/', '/files/')}`;
    }
    // If it's already a full URL (http/https) or data URL, return as-is
    return company.logo;
  }
  return generateAvatar(company.name);
}

