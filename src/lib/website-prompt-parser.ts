import type { DesignConceptId, WebsiteIndustry } from '../types/website-studio.ts';

export interface ExtractedWebsiteSpec {
  businessName: string;
  city: string;
  industry: WebsiteIndustry;
  whatsappNumber?: string;
  phone?: string;
  email?: string;
  headline?: string;
  ctaLabel?: string;
  serviceAreas?: string[];
  requestedServices?: string[];
  includeGoogleMap?: boolean;
  includePreferredDate?: boolean;
  requireEmail?: boolean;
  requireAddress?: boolean;
  customColors?: {
    primaryColor?: string;
    accentColor?: string;
    contrastBgColor?: string;
    backgroundColor?: string;
    surfaceColor?: string;
  };
  requestedPages?: string[];
  replicateUrl?: string;
  designConcept: DesignConceptId;
}

const US_STATES_MAP: Record<string, string> = {
  alabama: 'AL',
  alaska: 'AK',
  arizona: 'AZ',
  arkansas: 'AR',
  california: 'CA',
  colorado: 'CO',
  connecticut: 'CT',
  delaware: 'DE',
  florida: 'FL',
  georgia: 'GA',
  hawaii: 'HI',
  idaho: 'ID',
  illinois: 'IL',
  indiana: 'IN',
  iowa: 'IA',
  kansas: 'KS',
  kentucky: 'KY',
  louisiana: 'LA',
  maine: 'ME',
  maryland: 'MD',
  massachusetts: 'MA',
  michigan: 'MI',
  minnesota: 'MN',
  mississippi: 'MS',
  missouri: 'MO',
  montana: 'MT',
  nebraska: 'NE',
  nevada: 'NV',
  'new hampshire': 'NH',
  'new jersey': 'NJ',
  'new mexico': 'NM',
  'new york': 'NY',
  'north carolina': 'NC',
  'north dakota': 'ND',
  ohio: 'OH',
  oklahoma: 'OK',
  oregon: 'OR',
  pennsylvania: 'PA',
  'rhode island': 'RI',
  'south carolina': 'SC',
  'south dakota': 'SD',
  tennessee: 'TN',
  texas: 'TX',
  utah: 'UT',
  vermont: 'VT',
  virginia: 'VA',
  washington: 'WA',
  'west virginia': 'WV',
  wisconsin: 'WI',
  wyoming: 'WY',
};

function normalizeLocationState(raw: string): string {
  let cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/[*_`"]/g, '')
    .trim()
    .replace(/[.,;]+$/, '');

  for (const [stateName, abbr] of Object.entries(US_STATES_MAP)) {
    const regex = new RegExp(`(?:,\\s*|\\s+)${stateName}$`, 'i');
    if (regex.test(cleaned)) {
      cleaned = cleaned.replace(regex, `, ${abbr}`);
      break;
    }
  }
  return cleaned;
}

export function inferWebsiteIndustryFromText(
  text: string,
  fallback: WebsiteIndustry = 'Roofing',
): WebsiteIndustry {
  const lower = text.toLowerCase();
  if (
    /\b(house\s*clean|home\s*clean|commercial\s*clean|office\s*clean|deep\s*clean|sofa\s*clean|upholstery\s*clean|move[- ]?in\/?move[- ]?out\s*clean|maid|housekeep|janitor|carpet\s*clean|window\s*clean|pressure\s*wash|cleaning\s+(?:company|services?|business(?:es)?|studio))\b/.test(
      lower,
    )
  ) {
    return 'Cleaning';
  }
  if (/\b(roof|roofing|shingle|hail|storm\s+damage|gutter)\b/.test(lower)) return 'Roofing';
  if (/\b(plumb|plumber|plumbing|drain|sewer|water\s+heater)\b/.test(lower)) return 'Plumbing';
  if (/\b(hvac|air\s*condition|furnace|heating\s*(?:and|&)\s*cooling|ac\s+repair)\b/.test(lower)) return 'HVAC';
  if (/\b(electr|electrician|electrical|panel\s+upgrade|ev\s+charger|wiring)\b/.test(lower)) return 'Electrical';
  if (/\b(landscap|hardscap|patio|lawn\s+care|irrigation)\b/.test(lower)) return 'Landscaping';
  if (/\b(renovat|remodel|kitchen\s+(?:and|&)\s+bath|home\s+renovation)\b/.test(lower)) return 'Home Renovation';
  if (/\b(construct|general\s+contractor|commercial\s+build|home\s+builder)\b/.test(lower)) return 'Construction';
  if (/\b(dent|dental|dentist|orthodont|implant|invisalign)\b/.test(lower)) return 'Dental';
  if (/\b(medical|clinic|physician|doctor|urgent\s*care|pediatric|chiropract)\b/.test(lower)) return 'Medical Clinic';
  if (/\b(law\s+firm|attorney|lawyer|legal|litigation|injury\s+firm)\b/.test(lower)) return 'Law Firm';
  if (/\b(real\s+estate|realtor|brokerage|realty|property\s+(?:group|agency|listings?)|prime\s+properties)\b/.test(lower)) return 'Real Estate';
  if (/\b(auto\s*repair|mechanic|brake\s+repair|transmission|car\s+repair|auto\s*shop|auto\s*body)\b/.test(lower)) {
    return 'Auto Repair';
  }
  if (/\b(restaurant|bistro|eatery|catering|fine\s+dining|cafe|pizzeria)\b/.test(lower)) return 'Restaurant';
  if (/\b(salon|med\s*spa|day\s*spa|esthetics|hair\s+styl|facial|beauty\s+studio)\b/.test(lower)) {
    return 'Salon & Spa';
  }
  return fallback;
}

function isGenericBusinessPhrase(candidate: string): boolean {
  const lower = candidate.trim().toLowerCase();
  return (
    /^(?:a|an|the)\s+/.test(lower) ||
    /^(?:local|modern|premium|new|custom|fictional|demo)\s+/.test(lower) ||
    /^(?:roofing|plumbing|hvac|electrical|dental|medical|law|real estate|cleaning|auto|restaurant|salon)\s*(?:company|business|contractor|clinic|firm|service|services|shop|studio)?$/.test(
      lower,
    )
  );
}

function parseColorPaletteFromPrompt(prompt: string): ExtractedWebsiteSpec['customColors'] {
  const lower = prompt.toLowerCase();

  // Explicit hex colors provided in prompt (up to 3: primary, accent, contrastBg)
  const hexMatches = prompt.match(/#[0-9a-fA-F]{6}\b/g);
  if (hexMatches && hexMatches.length >= 2) {
    return {
      primaryColor: hexMatches[0],
      accentColor: hexMatches[1],
      ...(hexMatches[2] ? { contrastBgColor: hexMatches[2] } : {}),
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F8FAFC',
    };
  }

  if (lower.includes('navy') && lower.includes('orange')) {
    return {
      primaryColor: '#0A192F',
      contrastBgColor: '#0F294A',
      accentColor: '#EA580C',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F8FAFC',
    };
  }
  if (lower.includes('navy') && (lower.includes('gold') || lower.includes('amber'))) {
    return {
      primaryColor: '#0A192F',
      contrastBgColor: '#0F294A',
      accentColor: '#D97706',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F8FAFC',
    };
  }
  if (lower.includes('navy')) {
    return {
      primaryColor: '#0A192F',
      contrastBgColor: '#0F294A',
      accentColor: '#2563EB',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F8FAFC',
    };
  }
  if (
    (lower.includes('emerald') || lower.includes('forest green') || lower.includes('sage') || lower.includes('green')) &&
    (lower.includes('teal') || lower.includes('mint') || lower.includes('aqua'))
  ) {
    return {
      primaryColor: '#065F46',
      contrastBgColor: '#064E3B',
      accentColor: '#0D9488',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F0FDF4',
    };
  }
  if (lower.includes('emerald') || /\bgreen\b/.test(lower)) {
    return {
      primaryColor: '#047857',
      contrastBgColor: '#064E3B',
      accentColor: '#10B981',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F0FDF4',
    };
  }
  if (lower.includes('teal') || lower.includes('cyan')) {
    return {
      primaryColor: '#0F766E',
      contrastBgColor: '#134E4A',
      accentColor: '#06B6D4',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F0FDFA',
    };
  }
  if (
    (lower.includes('charcoal') || lower.includes('obsidian') || /\bblack\b/.test(lower)) &&
    (lower.includes('gold') || lower.includes('amber') || lower.includes('brass'))
  ) {
    return {
      primaryColor: '#18181B',
      contrastBgColor: '#09090B',
      accentColor: '#D97706',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#FAFAFA',
    };
  }
  if (lower.includes('burgundy') || lower.includes('crimson') || lower.includes('maroon') || /\bred\b/.test(lower)) {
    return {
      primaryColor: '#881337',
      contrastBgColor: '#4C0519',
      accentColor: '#E11D48',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#FFF1F2',
    };
  }
  if (lower.includes('purple') || lower.includes('violet') || lower.includes('indigo') || lower.includes('plum')) {
    return {
      primaryColor: '#4338CA',
      contrastBgColor: '#1E1B4B',
      accentColor: '#7C3AED',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F5F3FF',
    };
  }
  if (lower.includes('orange') || lower.includes('terracotta') || lower.includes('copper')) {
    return {
      primaryColor: '#C2410C',
      contrastBgColor: '#1C1917',
      accentColor: '#EA580C',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#FFF7ED',
    };
  }
  return undefined;
}

function parseRequestedPagesFromPrompt(prompt: string): string[] | undefined {
  // 1. Heading-based bulleted or numbered lists (e.g. "### 2. Pages\nCreate:\n- Home\n- About")
  const pagesBlock = prompt.match(
    /(?:^|\n)#{0,4}\s*\d*\.?\s*(?:pages(?:\s+to\s+create)?|site\s+pages|navigation\s+pages)[^\n:]*:?\s*(?:create\s*:?)?\s*\n([\s\S]*?)(?:\n\s*\n|\n#{1,4}\s|\n[A-Z][a-z]+\s*:|$)/i,
  );
  if (pagesBlock?.[1]) {
    const lines = pagesBlock[1]
      .split('\n')
      .map((line) =>
        line
          .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
          .replace(/\s+landing\s+page$/i, '')
          .replace(/[*_`]/g, '')
          .trim(),
      )
      .filter((item) => item.length >= 2 && item.length <= 70 && !item.includes(':'));
    if (lines.length >= 2) {
      return lines.slice(0, 20);
    }
  }

  // 2. Inline comma/pipe-separated page list (e.g. "Pages: Home, About, Treatments, Doctors, Pricing, Contact")
  const inlineMatch = prompt.match(
    /(?:pages(?:\s+to\s+(?:create|include))?|include\s+pages|create\s+pages|with\s+pages)\s*:\s*([^\n.;]{5,320})/i,
  );
  if (inlineMatch?.[1]) {
    const items = inlineMatch[1]
      .split(/\s*(?:,|\||\band\b)\s*/i)
      .map((item) => item.replace(/^\s*\d+[.)]\s*/, '').replace(/\s+landing\s+page$/i, '').trim())
      .filter((item) => item.length >= 2 && item.length <= 60);
    if (items.length >= 2) {
      return items.slice(0, 20);
    }
  }

  return undefined;
}

function parseRequestedServicesFromPrompt(prompt: string): string[] | undefined {
  const inlineMatch = prompt.match(
    /(?:^|\n)\s*[-*•]?\s*(?:services(?:\s+offered)?|core\s+services|our\s+services)\s*:\s*([^\n.;]{4,360})/i,
  );
  if (inlineMatch?.[1]) {
    const items = inlineMatch[1]
      .split(/\s*(?:,|\||\band\b)\s*/i)
      .map((item) => item.replace(/[*_`]/g, '').trim())
      .filter((item) => item.length >= 2 && item.length <= 70);
    if (items.length >= 2) {
      return items.slice(0, 12);
    }
  }
  return undefined;
}

export function extractWebsiteSpecFromPrompt(prompt: string): ExtractedWebsiteSpec {
  const lower = prompt.toLowerCase();
  const industry = inferWebsiteIndustryFromText(prompt, 'Roofing');

  // 1. Business Name
  let businessName = `${industry} Local Partners`;
  const calledBold = prompt.match(/(?:called|named)\s+\*\*([^*]{2,90})\*\*/i);
  const calledQuoted = prompt.match(/(?:called|named)\s+["“']([^"”']{2,90})["”']/i);
  const calledPlain = prompt.match(
    /(?:called|named)\s+([A-Z][A-Za-z0-9&'.\-\s]{1,70}?)(?=\s*(?:,|\.|\n|targeting|serving|based\s+in|located\s+in|\bin\s+[A-Z]|\bfor\s+|$))/,
  );
  const labelBusiness = prompt.match(/(?:business\s*name|company\s*name|brand\s*name)\s*:\s*[*_`"]?([^\n*_`"]{2,90})[*_`"]?/i);
  const forBold = prompt.match(/for\s+(?:a|an)?[^.\n]*?\*\*([^*]{2,90})\*\*/i);
  const websiteForPlain = prompt.match(
    /(?:website|web\s*site|site|landing\s+page)\s+for\s+([A-Z][A-Za-z0-9&'.\-\s]{2,70}?)(?=\s+(?:in|targeting|serving|based\s+in|located\s+in|with|using)\b|[.,\n]|$)/,
  );

  const candidates = [
    calledBold?.[1],
    calledQuoted?.[1],
    calledPlain?.[1],
    labelBusiness?.[1],
    forBold?.[1],
    websiteForPlain?.[1],
  ]
    .map((c) => (c || '').replace(/[*_`"]/g, '').trim())
    .filter((c) => c.length >= 2 && !isGenericBusinessPhrase(c));

  if (candidates[0]) {
    businessName = candidates[0];
  }

  // 2. City / Target Market (explicit Location: label first, then targeting/located in, hyphenated X-based, then in City)
  let city = 'Austin, TX';
  const labelLocation = prompt.match(/(?:^|\n)\s*[-*•]?\s*(?:location|city|market)\s*:\s*([A-Za-z0-9\s–\-,.]{3,60}?)(?:\.|;|\n|$)/i);
  const targetMatch = prompt.match(
    /(?:targeting|serving|based\s+in|located\s+in)\s+([A-Za-z0-9\s–\-,.]{3,60}?)(?:\.|;|\n|\s+\bwith\b|\s+\busing\b|\s+\band\b\s+(?:pages|navy|orange|emerald|green|teal)|$)/i,
  );
  const hyphenBasedMatch = prompt.match(
    /\b([A-Z][a-zA-Z]{2,24}(?:\s+[A-Z][a-zA-Z]{2,20})?)-based\b/,
  );
  const cityStateCommaMatch = prompt.match(
    /\bin\s+([A-Z][a-zA-Z\s–\-]{1,35}?,\s*(?:[A-Z]{2}|(?:New|North|South|West|Rhode)\s+[A-Za-z]{4,12}|[A-Za-z]{3,14}))(?=\s*(?:[.,;\n]|with\b|using\b|featuring\b|offering\b|and\b|$))/i,
  );
  const cityOnlyMatch = prompt.match(
    /\bin\s+([A-Z][a-zA-Z]{2,25}(?:\s+[A-Z][a-zA-Z]{2,20})?)(?=\s*(?:\.|,|\n|with|using|featuring|offering|$))/,
  );

  if (labelLocation?.[1]) {
    city = normalizeLocationState(labelLocation[1]);
  } else if (targetMatch?.[1]) {
    city = normalizeLocationState(targetMatch[1]);
  } else if (cityStateCommaMatch?.[1]) {
    city = normalizeLocationState(cityStateCommaMatch[1]);
  } else if (hyphenBasedMatch?.[1]) {
    city = normalizeLocationState(hyphenBasedMatch[1]);
  } else if (lower.includes('dallas') && lower.includes('fort worth')) {
    city = 'Dallas–Fort Worth, TX';
  } else if (cityOnlyMatch?.[1]) {
    city = normalizeLocationState(cityOnlyMatch[1]);
  }

  // 3. Service Areas & Services
  let serviceAreas: string[] | undefined;
  const areasInline = prompt.match(/(?:service\s+areas|areas\s+served|communities\s+served)\s*:\s*([^\n.]{4,240})/i);
  if (areasInline?.[1]) {
    const parsedAreas = areasInline[1]
      .split(/\s*(?:,|\|)\s*/)
      .map((a) => a.trim())
      .filter((a) => a.length >= 2 && a.length <= 50);
    if (parsedAreas.length > 0) serviceAreas = parsedAreas.slice(0, 12);
  } else if (lower.includes('dallas') || lower.includes('fort worth') || lower.includes('dfw')) {
    serviceAreas = ['Dallas', 'Fort Worth', 'Plano', 'Frisco', 'Arlington', 'Irving'];
  }

  const requestedServices = parseRequestedServicesFromPrompt(prompt);

  // 4. Phone, WhatsApp & Email
  const waLinkMatch = prompt.match(/wa\.me\/(\d{7,16})/i);
  const waNumMatch = prompt.match(/whatsapp[^:\n]*[:\s]+\*\*?(\+?\d[\d\s()-]{6,18}\d)\*\*?/i);
  const explicitPhoneMatch = prompt.match(/(?:^|\n|\s)(?:phone|call|tel|telephone)[^:\n]*[:\s]+\*\*?(\+?\d[\d\s()-]{6,18}\d)\*\*?/i);
  const anyPhoneMatch = prompt.match(/(\+\d{9,15}|\(\d{3}\)\s*\d{3}[-.\s]\d{4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/);

  const rawWhatsapp = waNumMatch?.[1] || (waLinkMatch ? `+${waLinkMatch[1]}` : '');
  const rawPhone = explicitPhoneMatch?.[1] || anyPhoneMatch?.[1] || rawWhatsapp;

  const whatsappNumber = rawWhatsapp
    ? rawWhatsapp.replace(/[^\d+]/g, '')
    : lower.includes('whatsapp') && rawPhone
      ? rawPhone.replace(/[^\d+]/g, '')
      : undefined;
  const phone = rawPhone ? rawPhone.trim() : whatsappNumber;

  const emailMatch = prompt.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  const email = emailMatch?.[1]?.trim();

  // 5. Headline & Primary CTA
  const headlineMatch = prompt.match(
    /(?:suggested\s+headline|hero\s+headline|headline)\s*:\s*["“']?([^"”'\n]{6,180})["”']?/i,
  );
  const headline = headlineMatch?.[1]?.replace(/["”']$/, '').trim();

  const ctaMatch = prompt.match(
    /(?:primary\s+cta|cta\s+button|cta\s+label|button\s+text|call\s+to\s+action)\s*:\s*["“']?([^"”'\n]{3,60})["”']?/i,
  );
  const ctaLabel = ctaMatch?.[1]?.replace(/["”']$/, '').trim();

  // 6. Feature requirements (Maps, Preferred Date, Email/Address optionality)
  const includeGoogleMap = /\b(google\s+maps?|maps?\s+location|location\s+map|interactive\s+map|map\s+section)\b/i.test(
    prompt,
  );
  const includePreferredDate = /\b(preferred\s+(?:\w+\s+)?date|booking\s+date|date\s+required)\b/i.test(
    prompt,
  );
  const collectLineMatch = prompt.match(/collect(?:s|ing)?\s+([^\n.;]{6,160})/i);
  const collectClause = collectLineMatch?.[1]?.toLowerCase() || '';
  const requireEmail = collectClause
    ? collectClause.includes('email')
    : !includePreferredDate;
  const requireAddress = collectClause
    ? collectClause.includes('address') || collectClause.includes('location')
    : !includePreferredDate;

  // 7. Custom Colors & Design Concept
  const customColors = parseColorPaletteFromPrompt(prompt);
  const requestedPages = parseRequestedPagesFromPrompt(prompt);

  const designConcept: DesignConceptId =
    lower.includes('luxur') || lower.includes('editorial')
      ? 'luxury_editorial'
      : lower.includes('minimal')
        ? 'modern_minimal'
        : 'bold_conversion';

  const urlMatch = prompt.match(
    /(?:replicate|clone|copy|match|similar\s+to|inspired\s+by|design\s+(?:of|from)|reference\s+url[:\s]*)\s*(?:the\s+design\s+of\s+)?(https?:\/\/[^\s"'<>)]+)/i,
  ) || prompt.match(/\b(https?:\/\/[^\s"'<>)]+)/i);
  const rawCandidateUrl = urlMatch?.[1]?.trim();
  const replicateUrl =
    rawCandidateUrl && !rawCandidateUrl.includes('wa.me/') && !rawCandidateUrl.includes('google.com/maps')
      ? rawCandidateUrl.replace(/[.,;]+$/, '')
      : undefined;

  return {
    businessName,
    city,
    industry,
    whatsappNumber,
    phone,
    email,
    headline,
    ctaLabel,
    serviceAreas,
    requestedServices,
    includeGoogleMap,
    includePreferredDate,
    requireEmail,
    requireAddress,
    customColors,
    requestedPages,
    ...(replicateUrl ? { replicateUrl } : {}),
    designConcept,
  };
}
