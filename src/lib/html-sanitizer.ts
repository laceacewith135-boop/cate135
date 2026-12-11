/**
 * Sanitizes AI-generated or user-edited HTML fragments so `custom_html` Studio sections
 * render crisp bespoke Tailwind/CSS layouts safely without XSS vectors.
 */
export function sanitizeSafeHtmlFragment(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  let cleaned = rawHtml
    // Strip executable or dangerous container tags with their inner contents
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, '')
    .replace(/<embed\b[^>]*>[\s\S]*?<\/embed\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    // Strip self-closing dangerous tags
    .replace(/<(?:script|iframe|object|embed|link|meta|base|svg\s+onload)\b[^>]*\/?>/gi, '');

  // Strip HTML comments (can conceal conditional scripts)
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');

  // Strip all inline event handlers (onclick=, onerror=, onload=, etc.)
  cleaned = cleaned.replace(
    /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    '',
  );

  // Strip dangerous URI schemes in href, src, action, formaction, poster, xlink:href
  cleaned = cleaned.replace(
    /\s+(href|src|action|formaction|poster|xlink:href)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:text\/html)[\s\S]*?\2/gi,
    ' $1="#"',
  );
  cleaned = cleaned.replace(
    /\s+(href|src|action|formaction|poster|xlink:href)\s*=\s*(?:javascript:|vbscript:|data:text\/html)[^\s>]*/gi,
    ' $1="#"',
  );

  // Strip srcdoc attributes
  cleaned = cleaned.replace(/\s+srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  return cleaned.trim().slice(0, 48_000);
}

export function sanitizeScopedCssFragment(rawCss: string): string {
  if (!rawCss || typeof rawCss !== 'string') return '';
  return rawCss
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/<\/?style[^>]*>/gi, '')
    .trim()
    .slice(0, 12_000);
}
