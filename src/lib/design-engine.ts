import type {
  DesignConceptId,
  DesignConceptProposal,
  DesignTokens,
  PageType,
  StudioMediaAsset,
  StudioPropertyItem,
  StudioSection,
  WebsiteFooterConfig,
  WebsiteIndustry,
  WebsiteNavItem,
  WebsiteSeoDefaults,
} from '../types/website-studio.ts';

export const SUPPORTED_WEBSITE_INDUSTRIES: WebsiteIndustry[] = [
  'Roofing',
  'Plumbing',
  'HVAC',
  'Electrical',
  'Landscaping',
  'Construction',
  'Home Renovation',
  'Dental',
  'Medical Clinic',
  'Law Firm',
  'Real Estate',
  'Cleaning',
  'Auto Repair',
  'Restaurant',
  'Salon & Spa',
];

export interface CuratedPhotoEntry {
  id: string;
  url: string;
  title: string;
  alt: string;
  aspectRatio: '16:9' | '4:3';
  industries: WebsiteIndustry[];
}

export const CURATED_STUDIO_PHOTOS: CuratedPhotoEntry[] = [
  {
    id: 'roofing_hero',
    url: '/src/assets/images/roofing_architectural_hero_1796890022868.jpg',
    title: 'Architectural Standing-Seam & Shingle Residence',
    alt: 'Contemporary limestone and timber home with charcoal standing-seam metal and shingle roof at golden hour',
    aspectRatio: '16:9',
    industries: ['Roofing', 'Construction', 'Real Estate'],
  },
  {
    id: 'roofing_detail',
    url: '/src/assets/images/roofing_craft_detail_1796890020738.jpg',
    title: 'Precision Metal Roof & Cedar Soffit Joinery',
    alt: 'Architectural detail of matte black standing seam metal roofing meeting custom bronze flashing and cedar soffit',
    aspectRatio: '4:3',
    industries: ['Roofing', 'Construction', 'Home Renovation'],
  },
  {
    id: 'dental_studio',
    url: '/src/assets/images/dental_clinic_hero_1796890022265.jpg',
    title: 'Modern Architectural Clinic Interior',
    alt: 'Bright modern dental and medical clinic reception with travertine stone desk, white oak walls, and daylight',
    aspectRatio: '16:9',
    industries: ['Dental', 'Medical Clinic', 'Salon & Spa', 'Law Firm'],
  },
  {
    id: 'renovation_kitchen',
    url: '/src/assets/images/renovation_kitchen_hero_1796890021654.jpg',
    title: 'Custom Quartzite Kitchen Renovation',
    alt: 'Custom luxury kitchen remodel with honed quartzite waterfall island, white oak cabinetry, and brushed brass lighting',
    aspectRatio: '16:9',
    industries: ['Home Renovation', 'Construction', 'Real Estate', 'Cleaning', 'Restaurant'],
  },
  {
    id: 'renovation_bath',
    url: '/src/assets/images/renovation_bath_detail_1796890021598.jpg',
    title: 'Sculptural Limestone Spa Bath Remodel',
    alt: 'Custom primary bathroom remodel with freestanding soaking tub, limestone tile, and frameless glass shower',
    aspectRatio: '4:3',
    industries: ['Home Renovation', 'Plumbing', 'Salon & Spa', 'Cleaning'],
  },
  {
    id: 'cleaning_residential',
    url: '/src/assets/images/cleaning_residential_living_1796937320206.jpg',
    title: 'Sunlit Coastal Residential Living & Sofa Care',
    alt: 'Spotless modern coastal living room and cream linen sectional sofa after residential cleaning service',
    aspectRatio: '16:9',
    industries: ['Cleaning', 'Real Estate', 'Home Renovation'],
  },
  {
    id: 'cleaning_commercial',
    url: '/src/assets/images/cleaning_office_commercial_1796937319820.jpg',
    title: 'Sparkling Commercial Office Workspace Care',
    alt: 'Clean modern office floor with gleaming polished floors, glass conference room, and organized desks',
    aspectRatio: '16:9',
    industries: ['Cleaning', 'Law Firm', 'Real Estate'],
  },
  {
    id: 'cleaning_sofa',
    url: '/src/assets/images/cleaning_sofa_upholstery_1796937320269.jpg',
    title: 'Deep Upholstery & Sofa Steam Restoration',
    alt: 'Freshly deep-cleaned beige linen upholstered sofa in a bright coastal living room',
    aspectRatio: '4:3',
    industries: ['Cleaning'],
  },
  {
    id: 'cleaning_kitchen',
    url: '/src/assets/images/cleaning_deep_kitchen_1796937320648.jpg',
    title: 'Detailed Kitchen & Stone Surface Deep Clean',
    alt: 'Spotless modern kitchen countertop, sparkling chrome faucet, and stainless appliances after deep cleaning',
    aspectRatio: '4:3',
    industries: ['Cleaning', 'Home Renovation'],
  },
  {
    id: 'exterior_twilight',
    url: '/src/assets/images/home_services_exterior_1796890022002.jpg',
    title: 'Twilight Architectural Exterior & Landscape',
    alt: 'Upscale modern residential exterior at twilight with custom stone walkway, native landscaping, and architectural lighting',
    aspectRatio: '16:9',
    industries: ['Landscaping', 'Electrical', 'HVAC', 'Auto Repair', 'Real Estate', 'Roofing'],
  },
  {
    id: 'luxury_villa_mombasa',
    url: '/src/assets/images/luxury_villa_mombasa_1796940894189.jpg',
    title: 'Cliffside Ocean Villa With Infinity Pool',
    alt: 'Luxury modern coastal villa exterior with infinity swimming pool overlooking ocean at sunset',
    aspectRatio: '16:9',
    industries: ['Real Estate', 'Construction'],
  },
  {
    id: 'luxury_penthouse_interior',
    url: '/src/assets/images/luxury_penthouse_interior_1796940906881.jpg',
    title: 'Executive Oceanfront Penthouse Living Space',
    alt: 'High-end luxury modern oceanfront penthouse living room with floor-to-ceiling glass terrace doors at sunset',
    aspectRatio: '16:9',
    industries: ['Real Estate', 'Home Renovation'],
  },
  {
    id: 'coastal_waterfront_residence',
    url: '/src/assets/images/coastal_waterfront_residence_1796940918361.jpg',
    title: 'Private Waterfront Residence & Mooring',
    alt: 'Modern luxury coastal villa with private waterfront dock, palm trees, and pool at twilight',
    aspectRatio: '4:3',
    industries: ['Real Estate'],
  },
];

export function selectPhotographyForIndustry(industry: WebsiteIndustry): {
  hero: StudioMediaAsset;
  secondary: StudioMediaAsset;
  gallery: StudioMediaAsset[];
} {
  const matched = CURATED_STUDIO_PHOTOS.filter((p) => p.industries.includes(industry));
  const safeFallbackPool =
    industry === 'Roofing' || industry === 'Construction'
      ? CURATED_STUDIO_PHOTOS
      : CURATED_STUDIO_PHOTOS.filter((p) => p.id !== 'roofing_hero' && p.id !== 'roofing_detail');

  const pool = matched.length >= 2 ? matched : [...matched, ...safeFallbackPool.filter((p) => !matched.some((m) => m.id === p.id))];
  const heroEntry = pool.find((p) => p.aspectRatio === '16:9') || pool[0] || safeFallbackPool[0];
  const secondaryEntry =
    pool.find((p) => p.id !== heroEntry.id) || pool[1] || safeFallbackPool[1] || heroEntry;

  const galleryEntries = (
    pool.length >= 4
      ? pool
      : [...pool, ...safeFallbackPool.filter((p) => !pool.some((m) => m.id === p.id))]
  ).slice(0, 4);

  return {
    hero: {
      url: heroEntry.url,
      alt: heroEntry.alt,
      aspectRatio: heroEntry.aspectRatio,
      caption: 'Illustrative industry photography',
      isClientOwned: false,
    },
    secondary: {
      url: secondaryEntry.url,
      alt: secondaryEntry.alt,
      aspectRatio: secondaryEntry.aspectRatio,
      caption: 'Illustrative service showcase',
      isClientOwned: false,
    },
    gallery: galleryEntries.map((g) => ({
      url: g.url,
      alt: g.alt,
      aspectRatio: g.aspectRatio,
      caption: `${g.title} (Illustrative template photo — replace with verified client work)`,
      isClientOwned: false,
    })),
  };
}

export const DESIGN_CONCEPT_PRESETS: Record<
  DesignConceptId,
  {
    label: string;
    tagline: string;
    visualDirection: string;
    typographySummary: string;
    layoutStrategy: string;
    tokens: DesignTokens;
  }
> = {
  luxury_editorial: {
    label: 'Luxury & Editorial',
    tagline: 'Architectural restraint, refined serif display typography, and generous breathing room.',
    visualDirection: 'Warm limestone canvas, deep espresso contrast bands, 1px hairline structure, editorial photography.',
    typographySummary: 'Playfair Display + Plus Jakarta Sans',
    layoutStrategy: 'Asymmetric editorial hero, 2-column magazine capability breakdown, full-bleed project showcase.',
    tokens: {
      paletteId: 'editorial_stone',
      conceptId: 'luxury_editorial',
      backgroundColor: '#FBF9F5',
      surfaceColor: '#F3EFE7',
      contrastBgColor: '#191714',
      contrastTextColor: '#FAF8F5',
      primaryColor: '#191714',
      accentColor: '#9A6B32',
      textColor: '#1D1B18',
      mutedTextColor: '#665F54',
      borderColor: '#E4DDD0',
      displayFont: '"Playfair Display", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      radiusScale: 'sharp',
      spacingScale: 'airy',
      buttonStyle: 'editorial_underline',
      headerStyle: 'editorial_top',
      footerStyle: 'architectural',
    },
  },
  modern_minimal: {
    label: 'Modern & Minimal',
    tagline: 'Swiss-grid clarity, disciplined whitespace, crisp hairlines, and balanced visual weight.',
    visualDirection: 'Pure neutral surfaces, obsidian slate accents, geometric sans typography, zero decorative clutter.',
    typographySummary: 'Plus Jakarta Sans + DM Sans',
    layoutStrategy: 'Centered typographic hero with architectural visual frame, asymmetric bento capabilities, comparison pricing.',
    tokens: {
      paletteId: 'swiss_slate',
      conceptId: 'modern_minimal',
      backgroundColor: '#FFFFFF',
      surfaceColor: '#F6F8FB',
      contrastBgColor: '#0F172A',
      contrastTextColor: '#F8FAFC',
      primaryColor: '#0F172A',
      accentColor: '#0284C7',
      textColor: '#0F172A',
      mutedTextColor: '#526072',
      borderColor: '#E2E8F0',
      displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"DM Sans", system-ui, sans-serif',
      radiusScale: 'refined',
      spacingScale: 'balanced',
      buttonStyle: 'solid',
      headerStyle: 'minimal_bar',
      footerStyle: 'minimal_row',
    },
  },
  bold_conversion: {
    label: 'Bold & Conversion-Focused',
    tagline: 'High-contrast authority built to capture urgent service inquiries and phone calls immediately.',
    visualDirection: 'Deep obsidian hero canvas, direct above-the-fold estimate capture, high-legibility condensed headings.',
    typographySummary: 'Outfit + DM Sans',
    layoutStrategy: 'Split hero with embedded live estimate form, measurable proof ribbon, step-by-step process & sticky click-to-call.',
    tokens: {
      paletteId: 'obsidian_cobalt',
      conceptId: 'bold_conversion',
      backgroundColor: '#F8FAFC',
      surfaceColor: '#FFFFFF',
      contrastBgColor: '#0B1324',
      contrastTextColor: '#FFFFFF',
      primaryColor: '#1D4ED8',
      accentColor: '#D97706',
      textColor: '#0F172A',
      mutedTextColor: '#475569',
      borderColor: '#DCE3EE',
      displayFont: '"Outfit", system-ui, sans-serif',
      bodyFont: '"DM Sans", system-ui, sans-serif',
      radiusScale: 'refined',
      spacingScale: 'balanced',
      buttonStyle: 'solid',
      headerStyle: 'conversion_sticky',
      footerStyle: 'conversion_directory',
    },
  },
};

export interface IndustryStrategy {
  industry: WebsiteIndustry;
  audience: string;
  primaryGoal: string;
  recommendedConcept: DesignConceptId;
  accentOverride?: { primaryColor: string; accentColor: string };
  heroEyebrow: string;
  heroHeadline: (biz: string, city: string) => string;
  heroSubheadline: (biz: string, city: string) => string;
  primaryCta: string;
  secondaryCta: string;
  trustHighlights: Array<{ value: string; label: string }>;
  coreServices: Array<{ title: string; description: string; tag: string }>;
  processSteps: Array<{ title: string; description: string }>;
  pricingPackages: Array<{
    name: string;
    audience: string;
    priceLabel: string;
    cadence: string;
    summary: string;
    featured?: boolean;
    limits: string[];
    ctaLabel: string;
  }>;
  faqs: Array<{ question: string; answer: string }>;
  aboutNarrative: string;
}

export const INDUSTRY_INTELLIGENCE: Record<WebsiteIndustry, IndustryStrategy> = {
  Roofing: {
    industry: 'Roofing',
    audience: 'Homeowners and commercial property owners needing inspections, storm restoration, or roof replacement',
    primaryGoal: 'Schedule on-site roof inspections and capture detailed estimate requests',
    recommendedConcept: 'bold_conversion',
    heroEyebrow: 'Residential & Storm Restoration Roofing',
    heroHeadline: (biz, city) => `Precision Roof Replacement & Storm Restoration Across ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} protects ${city} properties with documented inspections, written itemized scopes, and standing-seam metal or architectural shingle systems built for extreme weather.`,
    primaryCta: 'Schedule Free Roof Inspection',
    secondaryCta: 'View Roofing Systems',
    trustHighlights: [
      { value: 'Written', label: 'Itemized Project Scopes' },
      { value: 'Photo-First', label: 'Deck & Flashing Audits' },
      { value: 'Local Crew', label: 'Dedicated Project Lead' },
      { value: 'Clean Site', label: 'Magnetic Nail Sweep' },
    ],
    coreServices: [
      {
        title: 'Architectural Shingle & Standing-Seam Metal Replacements',
        description: 'Complete tear-off, decking verification, synthetic underlayment, and Class-4 impact-rated assemblies.',
        tag: 'Replacement',
      },
      {
        title: 'Hail & Wind Storm Damage Documentation',
        description: 'Comprehensive photo reports covering shingles, soft metals, ridge vents, and flashing integrity.',
        tag: 'Storm Audit',
      },
      {
        title: 'Targeted Leak Diagnostics & Flashing Repair',
        description: 'Resolution of chimney counter-flashing, pipe boot failures, valley troughs, and skylight seals.',
        tag: 'Repairs',
      },
      {
        title: 'Attic Ventilation & Gutter Protection',
        description: 'Balanced intake and exhaust airflow paired with seamless aluminum drainage gutters.',
        tag: 'Envelope',
      },
    ],
    processSteps: [
      { title: 'Book Inspection Window', description: 'Pick a morning or afternoon slot online or by direct phone.' },
      { title: 'Documented Roof & Attic Audit', description: 'We photograph slope conditions, valleys, and deck ventilation.' },
      { title: 'Line-Item Written Proposal', description: 'Review material grades, timeline, and warranty terms transparently.' },
      { title: 'Protected Installation & Sweep', description: 'Landscaping is draped, work is inspected, and yards are magnet-swept.' },
    ],
    pricingPackages: [
      {
        name: 'Targeted Repair & Seal',
        audience: 'Localized leaks & storm wear',
        priceLabel: 'From $450',
        cadence: 'per scoped repair',
        summary: 'Ideal when structural decking is sound and isolated flashing or shingles need restoration.',
        limits: ['Slope photo assessment', 'Flashing & boot resealing', 'Color-matched shingle patching'],
        ctaLabel: 'Request Repair Quote',
      },
      {
        name: 'Class-4 Architectural System',
        audience: 'Full residential protection',
        priceLabel: 'Custom Quote',
        cadence: 'itemized by square',
        summary: 'Impact-resistant shingle roof with synthetic underlayment and balanced ridge ventilation.',
        featured: true,
        limits: ['Full tear-off & deck check', 'Ice & water shield in valleys', 'Manufacturer system warranty'],
        ctaLabel: 'Book Roof Measure',
      },
      {
        name: 'Architectural Standing-Seam',
        audience: 'Custom estates & longevity',
        priceLabel: 'Custom Quote',
        cadence: '24-gauge concealed fastener',
        summary: 'Engineered steel panels fabricated to roof geometry for superior heat reflection and lifespan.',
        limits: ['Concealed-clip thermal movement', 'Kynar finish color selection', 'Custom fabricated trim & valleys'],
        ctaLabel: 'Consult Metal Specialist',
      },
    ],
    faqs: [
      { question: 'What happens during the initial roof inspection?', answer: 'Our project specialist inspects shingle condition, flashing joints, penetrations, and attic ventilation, then walks you through clear photographs before discussing repair or replacement options.' },
      { question: 'How long does a typical residential roof replacement take?', answer: 'Most single-family shingle replacements are completed in one to two days depending on pitch, architectural complexity, and decking repairs.' },
      { question: 'How do you protect landscaping and driveways during tear-off?', answer: 'We position dump trailers carefully, drape flowerbeds and patios with protective tarps, and perform multiple rolling magnetic sweeps at completion.' },
    ],
    aboutNarrative: 'Built around accountable project supervision, documented inspections, and clean residential jobsites so property owners always know the true condition of their roof.',
  },

  Plumbing: {
    industry: 'Plumbing',
    audience: 'Homeowners facing urgent leaks, drain clogs, water heater failures, or pipe replacements',
    primaryGoal: 'Convert urgent calls and fast online dispatch requests',
    recommendedConcept: 'bold_conversion',
    accentOverride: { primaryColor: '#0F4C81', accentColor: '#0284C7' },
    heroEyebrow: 'Residential Service & Emergency Plumbing',
    heroHeadline: (biz, city) => `Fast, Upfront Plumbing Repairs & Water Heaters in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} dispatches stocked service trucks across ${city} with flat-rate pricing presented before work begins—from leak detection to tankless conversions.`,
    primaryCta: 'Request Plumbing Dispatch',
    secondaryCta: 'Explore Services',
    trustHighlights: [
      { value: 'Flat-Rate', label: 'Quotes Before Work Starts' },
      { value: 'Camera', label: 'Sewer Line Diagnostics' },
      { value: 'Stocked', label: 'Service Vehicles' },
      { value: 'Floor Care', label: 'Drop Cloths & Shoe Covers' },
    ],
    coreServices: [
      { title: 'Drain Clearing & Hydro-Jetting', description: 'Clearing kitchen, mainline, and root-intruded drains with camera verification.', tag: 'Drains' },
      { title: 'Tankless & Tank Water Heaters', description: 'Diagnostics, flushing, anode service, and high-efficiency hot water installations.', tag: 'Hot Water' },
      { title: 'Slab & Wall Leak Detection', description: 'Acoustic and pressure testing to pinpoint hidden copper or PEX line leaks cleanly.', tag: 'Leak Repair' },
      { title: 'Whole-Home Repiping & Fixtures', description: 'Replacing aging galvanized supply lines with modern Type-A PEX or copper manifolds.', tag: 'Upgrades' },
    ],
    processSteps: [
      { title: 'Call or Book Dispatch', description: 'Describe your plumbing issue and select an arrival window.' },
      { title: 'Inspect & Diagnose', description: 'Licensed technician locates the root cause and shows findings clearly.' },
      { title: 'Approve Flat-Rate Price', description: 'Review exact options upfront without open-ended hourly billing.' },
      { title: 'Repair & Pressure Test', description: 'Fixtures are flow-tested and work areas are wiped spotless.' },
    ],
    pricingPackages: [
      { name: 'Diagnostic & Minor Fix', audience: 'Faucets, valves & small leaks', priceLabel: 'Upfront Quote', cadence: 'flat-rate menu', summary: 'Clear assessment and immediate repair of shutoff valves, cartridges, and traps.', limits: ['Pressure check included', 'Parts stocked on truck', 'Clean workspace promise'], ctaLabel: 'Book Diagnostic' },
      { name: 'Mainline Camera & Clear', audience: 'Slow drains & recurring backups', priceLabel: 'Upfront Quote', cadence: 'camera verified', summary: 'Thorough mechanical or jetted clearing paired with fiber-optic line inspection.', featured: true, limits: ['HD sewer video check', 'Root & scale evaluation', 'Flow restoration test'], ctaLabel: 'Schedule Drain Service' },
      { name: 'Hot Water Replacement', audience: 'Aging or leaking tanks', priceLabel: 'Custom Quote', cadence: 'same-day options', summary: 'Removal of failed tank and code-compliant installation with expansion tank & pan.', limits: ['Haul-away of old unit', 'Code shutoff & pan install', 'System startup walkthrough'], ctaLabel: 'Price New Heater' },
    ],
    faqs: [
      { question: 'Do I see the full cost before repairs start?', answer: 'Yes. After diagnosing the issue on-site, your technician walks through an itemized flat-rate price for your approval before starting work.' },
      { question: 'Can you help find a water leak without tearing open every wall?', answer: 'Yes. We isolate hot/cold lines, perform pressure tests, and use acoustic listening tools to narrow down the exact leak location before making minimal access cuts.' },
    ],
    aboutNarrative: 'Focused on punctuality, clean drop-cloth work habits, and straight-forward flat-rate plumbing diagnostics for local households.',
  },

  HVAC: {
    industry: 'HVAC',
    audience: 'Homeowners needing reliable cooling, heating, air quality, and seasonal maintenance',
    primaryGoal: 'Book repair visits, tune-ups, and system replacement consultations',
    recommendedConcept: 'bold_conversion',
    accentOverride: { primaryColor: '#1E3A8A', accentColor: '#0284C7' },
    heroEyebrow: 'Heating, Cooling & Indoor Air Quality',
    heroHeadline: (biz, city) => `Dependable AC Repair & High-Efficiency Comfort in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} keeps ${city} homes comfortable through extreme heat and cold snaps with thorough system diagnostics, seasonal maintenance, and properly sized installations.`,
    primaryCta: 'Schedule HVAC Service',
    secondaryCta: 'Compare Systems',
    trustHighlights: [
      { value: 'Load-Sized', label: 'Manual-J Calculations' },
      { value: 'All Brands', label: 'Diagnostics & Repair' },
      { value: 'Airflow', label: 'Static Pressure Testing' },
      { value: 'Transparent', label: 'Repair vs Replace Advice' },
    ],
    coreServices: [
      { title: 'Rapid AC & Heat Pump Diagnostics', description: 'Electrical, refrigerant subcooling, and airflow troubleshooting for peak cooling reliability.', tag: 'Cooling' },
      { title: 'High-Efficiency System Replacements', description: 'Variable-speed inverter systems sized accurately for square footage and duct capacity.', tag: 'Installations' },
      { title: 'Furnace Safety & Heat Exchanger Checks', description: 'Carbon monoxide safety checks, ignitor service, and combustion tuning before winter.', tag: 'Heating' },
      { title: 'Ductwork Sealing & Whole-Home Filtration', description: 'Eliminating hot/cold room imbalances and improving indoor air purity.', tag: 'Air Quality' },
    ],
    processSteps: [
      { title: 'Select Service Window', description: 'Request same-day repair or a planned replacement consultation.' },
      { title: 'System Telemetry Audit', description: 'We check static pressure, temperature splits, and amp draws.' },
      { title: 'Compare Options Clearly', description: 'Side-by-side repair vs efficiency upgrade figures with no pressure.' },
      { title: 'Calibrated Commissioning', description: 'Systems are balanced and verified room by room.' },
    ],
    pricingPackages: [
      { name: '28-Point Seasonal Tune-Up', audience: 'Preventative reliability', priceLabel: '$89', cadence: 'per system', summary: 'Coil cleaning check, capacitor testing, drain line flush, and refrigerant health readouts.', limits: ['Condenser & coil inspection', 'Electrical amp verification', 'Drain line clearing'], ctaLabel: 'Book Tune-Up' },
      { name: 'Full System Diagnostic', audience: 'Warm air or unusual noises', priceLabel: 'Diagnostic Fee', cadence: 'credited toward repair', summary: 'Pinpoints failed components across blower, compressor, board, and thermostat.', featured: true, limits: ['Written diagnostic report', 'Upfront repair options', 'Multi-brand compatibility'], ctaLabel: 'Request Technician' },
      { name: 'Variable-Speed Upgrade', audience: 'Systems 12+ years old', priceLabel: 'Custom Quote', cadence: 'Manual-J sized', summary: 'Whisper-quiet multi-stage comfort engineered to reduce peak summer utility strain.', limits: ['Ductwork static check', 'New plenum & pad', 'Thermostat commissioning'], ctaLabel: 'Request Load Audit' },
    ],
    faqs: [
      { question: 'Should I repair my older AC or replace it?', answer: 'We measure compressor health, coil condition, and parts cost transparently so you can weigh repair value against energy savings on newer variable-speed equipment.' },
      { question: 'Why is Manual-J load sizing important for new systems?', answer: 'Oversized units short-cycle and leave indoor air humid. Proper load calculation ensures longer run cycles, even temperatures, and better efficiency.' },
    ],
    aboutNarrative: 'Dedicated to precision airflow balancing, honest diagnostics, and clean mechanical room craftsmanship.',
  },

  Electrical: {
    industry: 'Electrical',
    audience: 'Homeowners & commercial managers upgrading panels, EV chargers, lighting, and wiring',
    primaryGoal: 'Capture electrical upgrade quotes and safety inspection bookings',
    recommendedConcept: 'modern_minimal',
    accentOverride: { primaryColor: '#1E293B', accentColor: '#D97706' },
    heroEyebrow: 'Residential & Commercial Electrical Contracting',
    heroHeadline: (biz, city) => `Code-Compliant Panels, EV Chargers & Lighting in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} delivers clean conduit work, 200A service upgrades, whole-home surge protection, and Level 2 EV charging installations engineered to NEC safety standards in ${city}.`,
    primaryCta: 'Request Electrical Quote',
    secondaryCta: 'View Capabilities',
    trustHighlights: [
      { value: 'NEC Code', label: 'Permitted Installations' },
      { value: '200A / 400A', label: 'Service Upgrades' },
      { value: 'Level 2 EV', label: 'Dedicated Circuits' },
      { value: 'Labeled', label: 'Clean Breaker Directories' },
    ],
    coreServices: [
      { title: 'Main Service Panel Upgrades', description: 'Replacing aging fuse boxes or recalled panels with modern 200A/400A load centers.', tag: 'Panels' },
      { title: 'Home EV Charger Installations', description: 'Hardwired Level 2 charging stations with load calculation and utility coordination.', tag: 'EV Charging' },
      { title: 'Architectural & Recessed Lighting', description: 'Low-glare LED layouts, smart dimmers, landscape transformers, and under-cabinet lighting.', tag: 'Lighting' },
      { title: 'Standby Generator Transfer Switches', description: 'Whole-home surge defense and interlock/transfer switch readiness for power outages.', tag: 'Backup Power' },
    ],
    processSteps: [
      { title: 'Describe Your Project', description: 'Share panel photos or project goals when booking your estimate.' },
      { title: 'Load & Panel Audit', description: 'We verify service capacity, grounding, and conduit routing.' },
      { title: 'Permits & Fixed Quote', description: 'Clear line-item scope including city permitting and inspection.' },
      { title: 'Clean Finish & Labeling', description: 'Work is tested under load with every circuit neatly labeled.' },
    ],
    pricingPackages: [
      { name: 'EV Charger Dedicated Circuit', audience: 'Garage & carport charging', priceLabel: 'Upfront Quote', cadence: 'based on panel run', summary: 'Cleanly run 50A–60A circuit with industrial-grade outlet or hardwired unit install.', limits: ['Load calculation check', 'Clean EMT or Romex routing', 'Torque-verified terminations'], ctaLabel: 'Quote EV Install' },
      { name: '200A Panel Modernization', audience: 'Older 100A homes & additions', priceLabel: 'Custom Quote', cadence: 'permits included', summary: 'Full main breaker replacement, grounding electrode upgrade, and whole-home surge protector.', featured: true, limits: ['Utility coordination', 'Grounding & bonding update', 'Printed circuit directory'], ctaLabel: 'Book Panel Audit' },
      { name: 'Safety & Rewire Audit', audience: 'Home buyers & older wiring', priceLabel: 'Diagnostic Visit', cadence: 'written summary', summary: 'GFCI/AFCI verification, thermal panel scan, and troubleshooting tripped circuits.', limits: ['Thermal hot-spot check', 'Outlet polarity & ground test', 'Prioritized safety list'], ctaLabel: 'Schedule Safety Check' },
    ],
    faqs: [
      { question: 'Do I need a 200A upgrade before adding an EV charger?', answer: 'Not always. We perform an NEC load calculation on your existing panel—many homes qualify with smart load management or existing capacity.' },
      { question: 'Do you handle city electrical permits?', answer: 'Yes. For panel replacements, subpanels, and major circuit additions, we coordinate permitting and municipal inspection.' },
    ],
    aboutNarrative: 'Committed to tidy electrical closets, accurate load engineering, and uncompromised life-safety standards.',
  },

  Landscaping: {
    industry: 'Landscaping',
    audience: 'Homeowners investing in outdoor kitchens, stone patios, planting design, and irrigation',
    primaryGoal: 'Book on-site landscape design consultations',
    recommendedConcept: 'luxury_editorial',
    accentOverride: { primaryColor: '#1E3A2F', accentColor: '#9A6B32' },
    heroEyebrow: 'Landscape Architecture & Outdoor Living',
    heroHeadline: (biz, city) => `Architectural Hardscapes & Outdoor Living Spaces in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} designs and builds custom stone patios, native drought-tolerant gardens, pergolas, and evening landscape lighting tailored to properties throughout ${city}.`,
    primaryCta: 'Request Design Walkthrough',
    secondaryCta: 'Explore Outdoor Spaces',
    trustHighlights: [
      { value: 'Site Plans', label: 'Spatial Concept Layouts' },
      { value: 'Native Flora', label: 'Climate-Adapted Planting' },
      { value: 'Drainage', label: 'Grading & French Drains' },
      { value: 'Artisan Stone', label: 'Patios & Retaining Walls' },
    ],
    coreServices: [
      { title: 'Custom Stone Patios & Walkways', description: 'Architectural pavers, natural flagstone, seat walls, and engineered base preparation.', tag: 'Hardscaping' },
      { title: 'Outdoor Kitchens & Fire Features', description: 'Built-in grill islands, cedar or steel pergolas, and natural gas fire pits.', tag: 'Outdoor Living' },
      { title: 'Native Planting & Smart Drip Irrigation', description: 'Four-season botanical layers with hydro-zoned drip lines and rain sensors.', tag: 'Botanical' },
      { title: 'Architectural Evening Lighting', description: 'Warm brass path lights, tree uplighting, and low-voltage transformers.', tag: 'Lighting' },
    ],
    processSteps: [
      { title: 'Property Walk & Brief', description: 'Review topography, sun exposure, drainage, and how you entertain.' },
      { title: 'Concept Layout & Materials', description: 'Review spatial zones, natural stone samples, and planting palette.' },
      { title: 'Fixed Build Proposal', description: 'Clear phased or turnkey construction schedule.' },
      { title: 'Crafted Installation', description: 'Proper compaction, precision stonework, and irrigation programming.' },
    ],
    pricingPackages: [
      { name: 'Planting & Lighting Refresh', audience: 'Curb appeal & front yards', priceLabel: 'From $4,500', cadence: 'scoped design-build', summary: 'Bed re-edging, soil amendment, native perennials, mulch, and brass path lighting.', limits: ['Curated plant selection', 'Drip zone calibration', 'Warm 2700K LED fixtures'], ctaLabel: 'Plan Front Yard' },
      { name: 'Full Patio & Outdoor Living', audience: 'Backyard entertaining spaces', priceLabel: 'Custom Design', cadence: 'turnkey build', summary: 'Engineered patio terrace, seating wall, shade structure, and integrated landscape.', featured: true, limits: ['Compacted aggregate base', 'Drainage slope engineering', 'HOA submittal drawings'], ctaLabel: 'Book Site Walk' },
    ],
    faqs: [
      { question: 'Can you provide drawings for our HOA review board?', answer: 'Yes. Every design-build project can include scaled site plans, material spec sheets, and plant lists formatted for HOA architectural committees.' },
      { question: 'How do you prevent patio settling or drainage pooling?', answer: 'We excavate properly, install geotextile fabric and compacted crushed-stone bases, and laser-grade away from your foundation.' },
    ],
    aboutNarrative: 'Blending structural stonework and climate-smart horticulture into serene outdoor extensions of the home.',
  },

  Construction: {
    industry: 'Construction',
    audience: 'Commercial & residential clients planning structural builds, additions, and tenant improvements',
    primaryGoal: 'Qualify serious project inquiries and schedule pre-construction consultations',
    recommendedConcept: 'modern_minimal',
    accentOverride: { primaryColor: '#1E293B', accentColor: '#B45309' },
    heroEyebrow: 'General Contracting & Structural Builds',
    heroHeadline: (biz, city) => `Disciplined General Contracting & Custom Builds in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} delivers residential additions, commercial build-outs, and structural craftsmanship in ${city} with clear milestone schedules and rigorous site supervision.`,
    primaryCta: 'Schedule Pre-Construction Call',
    secondaryCta: 'Review Capabilities',
    trustHighlights: [
      { value: 'Milestone', label: 'Schedule Transparency' },
      { value: 'Permitted', label: 'Engineering Coordination' },
      { value: 'Dedicated', label: 'Site Superintendent' },
      { value: 'Detailed', label: 'Line-Item Budgets' },
    ],
    coreServices: [
      { title: 'Home Additions & Second-Story Builds', description: 'Seamless structural expansions tying new foundations and rooflines cleanly into existing architecture.', tag: 'Additions' },
      { title: 'Commercial Tenant Build-Outs', description: 'Retail, office, and hospitality interiors built to code on predictable opening timelines.', tag: 'Commercial' },
      { title: 'Structural Framing & Steel Beams', description: 'Load-bearing wall removals, engineered LVL/steel headers, and foundation underpinning.', tag: 'Structural' },
      { title: 'Pre-Construction Budgeting & Permitting', description: 'Constructability reviews, value engineering, and municipal permit management.', tag: 'Planning' },
    ],
    processSteps: [
      { title: 'Project Feasibility Review', description: 'Assess architectural plans, site access, and target investment range.' },
      { title: 'Transparent Pre-Con Estimate', description: 'Trade-by-trade cost breakdown with zero vague allowances.' },
      { title: 'Permits & Trade Scheduling', description: 'Locked construction calendar coordinated with licensed trades.' },
      { title: 'Supervised Execution & Handover', description: 'Weekly progress logs through final municipal sign-off.' },
    ],
    pricingPackages: [
      { name: 'Pre-Construction Feasibility', audience: 'Before breaking ground', priceLabel: 'Fixed Scope', cadence: 'planning phase', summary: 'Site walk, structural review, trade bids, and realistic build timeline.', limits: ['Zoning & setback check', 'Trade walk-throughs', 'Milestone budget model'], ctaLabel: 'Start Feasibility' },
      { name: 'Turnkey Design-Build', audience: 'Additions & custom structures', priceLabel: 'Contract Bid', cadence: 'milestone draws', summary: 'Full responsibility from structural concrete and framing through architectural finishes.', featured: true, limits: ['Dedicated superintendent', 'Weekly photo logs', 'Closeout warranty binder'], ctaLabel: 'Discuss Project' },
    ],
    faqs: [
      { question: 'Should we contact a contractor before finalizing architectural drawings?', answer: 'Yes. Early pre-construction feedback keeps architectural designs aligned with real local structural and material costs.' },
      { question: 'How are progress milestones and change orders documented?', answer: 'Every schedule milestone and material selection is logged in writing so budgets and timelines remain predictable.' },
    ],
    aboutNarrative: 'Built on field-tested scheduling, clear trade communication, and structural accountability from foundation to finish.',
  },

  'Home Renovation': {
    industry: 'Home Renovation',
    audience: 'Discerning homeowners remodeling kitchens, primary baths, and full interiors',
    primaryGoal: 'Book architectural design-build consultations',
    recommendedConcept: 'luxury_editorial',
    heroEyebrow: 'Architectural Interiors & Turnkey Remodeling',
    heroHeadline: (biz, city) => `Architectural Kitchens, Spa Baths & Whole-Home Renovations in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} unites interior architecture, custom millwork, and protected white-glove construction to transform lived-in homes across ${city}.`,
    primaryCta: 'Request In-Home Consultation',
    secondaryCta: 'Explore Craftsmanship',
    trustHighlights: [
      { value: 'Design + Build', label: 'Single Point of Ownership' },
      { value: 'HEPA Sealed', label: 'Living-Zone Dust Barriers' },
      { value: 'Fixed Scope', label: 'Clear Material Schedules' },
      { value: 'Daily Logs', label: 'Consistent Site Updates' },
    ],
    coreServices: [
      { title: 'Custom Kitchen Architecture', description: 'Rift-cut cabinetry, natural stone waterfall islands, structural wall openings, and hidden pantries.', tag: 'Kitchens' },
      { title: 'Primary Spa Bathroom Suites', description: 'Curbless wet rooms, heated stone floors, architectural brass fixtures, and custom vanities.', tag: 'Bathrooms' },
      { title: 'Whole-Home Interior Restorations', description: 'Hardwood flooring, steel-framed doors, custom millwork, and cohesive architectural lighting.', tag: 'Interiors' },
      { title: 'Material Curation & 3D Elevations', description: 'Every tile layout, grout joint, and cabinet elevation finalized before demolition begins.', tag: 'Design' },
    ],
    processSteps: [
      { title: 'In-Home Discovery', description: 'Walk the existing rooms, discuss how your household lives, and set budget parameters.' },
      { title: 'Architectural Plans & Finishes', description: 'Finalize spatial drawings, stone slabs, hardware, and lighting fixtures.' },
      { title: 'Locked Construction Schedule', description: 'Long-lead materials are ordered and staged prior to day one.' },
      { title: 'Dust-Contained Craftsmanship', description: 'Floor armor, air scrubbers, and meticulous finish carpentry through final walkthrough.' },
    ],
    pricingPackages: [
      { name: 'Primary Bath Suite', audience: 'Curbless wet room & custom vanity', priceLabel: 'Custom Scope', cadence: 'turnkey design-build', summary: 'Complete waterproofing systems, precision tile work, and custom millwork.', limits: ['Schluter/hydro-barrier waterproofing', 'Custom glass & brass fixtures', 'Dust-contained site protection'], ctaLabel: 'Explore Bath Remodel' },
      { name: 'Architectural Chef Kitchen', audience: 'Full layout & custom cabinetry', priceLabel: 'Custom Scope', cadence: 'turnkey design-build', summary: 'Structural openings, custom inset/frameless cabinetry, stone fabrication, and lighting.', featured: true, limits: ['3D elevation drawings', 'All trades coordinated', 'Pre-ordered finish staging'], ctaLabel: 'Plan Kitchen Remodel' },
      { name: 'Whole-Home Transformation', audience: 'Multi-room cohesive upgrades', priceLabel: 'Contract Bid', cadence: 'phased or vacant', summary: 'Unified flooring, architectural trim, kitchen, baths, and MEP upgrades.', limits: ['Master schedule management', 'Weekly client walkthroughs', 'Dedicated site lead'], ctaLabel: 'Book Whole-Home Consult' },
    ],
    faqs: [
      { question: 'How do you keep construction dust out of the rest of our home?', answer: 'We install ZipWall containment barriers, floor protection runners, and negative-pressure HEPA air scrubbers whenever working in occupied homes.' },
      { question: 'Why order materials before demolition starts?', answer: 'Staging cabinets, tile, and plumbing valves upfront avoids frustrating weeks of stalled work while waiting on backorders.' },
    ],
    aboutNarrative: 'Dedicated to calm, well-choreographed remodeling where refined interior design meets disciplined jobsite execution.',
  },

  Dental: {
    industry: 'Dental',
    audience: 'Local families and adults seeking preventive, cosmetic, implant, or emergency dental care',
    primaryGoal: 'Book new patient appointments and cosmetic consultations directly online',
    recommendedConcept: 'modern_minimal',
    accentOverride: { primaryColor: '#0F4C5C', accentColor: '#0D9488' },
    heroEyebrow: 'Preventive, Cosmetic & Restorative Dentistry',
    heroHeadline: (biz, city) => `Calm, Modern Family & Cosmetic Dentistry in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} pairs 3D digital diagnostics, gentle chairside care, and transparent treatment plans inside a serene ${city} dental studio.`,
    primaryCta: 'Book Appointment Online',
    secondaryCta: 'Explore Treatments',
    trustHighlights: [
      { value: '3D Digital', label: 'No Messy Putty Impressions' },
      { value: 'Same-Day', label: 'Urgent Toothache Slots' },
      { value: 'Clear Plans', label: 'Upfront Fee Breakdown' },
      { value: 'Comfort', label: 'Gentle Chairside Options' },
    ],
    coreServices: [
      { title: 'Comprehensive Preventive Hygiene & 3D Exams', description: 'Gentle ultrasonic cleanings, low-dose digital imaging, and thorough periodontal health reviews.', tag: 'Preventive' },
      { title: 'Invisalign Clear Aligners & Porcelain Veneers', description: 'Custom digital smile design calibrated to facial proportions and natural translucency.', tag: 'Cosmetic' },
      { title: 'Same-Day Ceramic Crowns & Guided Implants', description: 'Biocompatible ceramic restorations crafted for strength and natural bite comfort.', tag: 'Restorative' },
      { title: 'Gentle Emergency Relief', description: 'Prompt care for cracked teeth, lost crowns, or sudden discomfort.', tag: 'Urgent Care' },
    ],
    processSteps: [
      { title: 'Reserve Visit Time', description: 'Select a morning, midday, or late-afternoon slot online.' },
      { title: 'Calm Studio Welcome', description: 'Complete intake digitally and settle into a quiet treatment suite.' },
      { title: '3D Scan & Co-Discovery', description: 'See high-resolution images of your teeth alongside your dentist.' },
      { title: 'Transparent Care Plan', description: 'Clear insurance estimates and flexible payment options before treatment.' },
    ],
    pricingPackages: [
      { name: 'New Patient Wellness Visit', audience: 'First-time adult & teen guests', priceLabel: 'Clear Fee / PPO', cadence: 'complete exam & imaging', summary: 'Full periodontal check, low-dose digital X-rays, oral cancer screening, and doctor consult.', limits: ['3D digital scan preview', 'Insurance benefit check', 'Zero rushed appointments'], ctaLabel: 'Book First Visit' },
      { name: 'Cosmetic Smile Consultation', audience: 'Aligners, whitening & veneers', priceLabel: 'Consult Visit', cadence: 'digital simulation', summary: 'Preview alignment or subtle shade improvements tailored to your natural smile.', featured: true, limits: ['Digital smile preview', 'Shade & shape evaluation', 'Phased cost options'], ctaLabel: 'Schedule Smile Consult' },
    ],
    faqs: [
      { question: 'What if I feel anxious at the dentist?', answer: 'We schedule unhurried visits, explain every step gently before starting, and offer comfort amenities plus sedation options when needed.' },
      { question: 'Do you accept major dental insurance plans?', answer: 'Yes. Our front desk submits claims on your behalf and walks you through estimated out-of-pocket costs clearly before any procedure.' },
    ],
    aboutNarrative: 'A patient-centered dental practice combining calm hospitality with high-precision digital diagnostics.',
  },

  'Medical Clinic': {
    industry: 'Medical Clinic',
    audience: 'Local patients seeking primary care, urgent appointments, diagnostics, and wellness care',
    primaryGoal: 'Schedule patient appointments and new-patient intake inquiries',
    recommendedConcept: 'modern_minimal',
    accentOverride: { primaryColor: '#0F4C5C', accentColor: '#059669' },
    heroEyebrow: 'Comprehensive Outpatient & Primary Care',
    heroHeadline: (biz, city) => `Attentive, Evidence-Based Medical Care in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} provides unhurried primary care, preventive screenings, and prompt same-week appointments for patients and families in ${city}.`,
    primaryCta: 'Book Patient Visit',
    secondaryCta: 'Clinical Services',
    trustHighlights: [
      { value: 'Unhurried', label: 'Longer Doctor Visits' },
      { value: 'Same-Week', label: 'Acute Care Access' },
      { value: 'On-Site', label: 'Lab Draws & Screenings' },
      { value: 'Coordinated', label: 'Specialist Referrals' },
    ],
    coreServices: [
      { title: 'Preventive Primary Care & Annual Physicals', description: 'Comprehensive metabolic panels, cardiovascular screening, and long-term health planning.', tag: 'Primary Care' },
      { title: 'Same-Week Acute Illness Visits', description: 'Prompt clinical assessment for respiratory, sinus, minor injury, and infection concerns.', tag: 'Acute Care' },
      { title: 'Chronic Condition Management', description: 'Ongoing longitudinal care for hypertension, thyroid, diabetes, and metabolic wellness.', tag: 'Longitudinal' },
      { title: 'On-Site Diagnostics & Lab Coordination', description: 'Streamlined bloodwork and clear digital portal follow-ups without extra trips.', tag: 'Diagnostics' },
    ],
    processSteps: [
      { title: 'Request Visit Window', description: 'Choose an in-clinic or telehealth slot online.' },
      { title: 'Streamlined Digital Intake', description: 'Share medication and health history securely ahead of arrival.' },
      { title: 'Thorough Clinical Consult', description: 'Direct conversation with your provider with time for all questions.' },
      { title: 'Actionable Follow-Up', description: 'Clear care instructions and lab result explanations.' },
    ],
    pricingPackages: [
      { name: 'Insurance & PPO Visits', audience: 'Most major health plans', priceLabel: 'Standard Copay', cadence: 'billed to plan', summary: 'Primary care, acute visits, and annual preventive wellness covered under standard benefits.', limits: ['Benefit check upfront', 'On-site lab coordination', 'Direct portal messaging'], ctaLabel: 'Verify Coverage' },
      { name: 'Transparent Self-Pay Option', audience: 'Uninsured or high-deductible', priceLabel: 'Posted Rates', cadence: 'clear visit fee', summary: 'Straightforward published rates for office visits and basic lab panels with no surprise billing.', featured: true, limits: ['Known cost before visit', 'Discounted lab rates', 'Clear itemized receipt'], ctaLabel: 'Book Self-Pay Visit' },
    ],
    faqs: [
      { question: 'Are you accepting new primary care patients?', answer: 'Yes. New patients can book initial wellness or acute appointments online, and our care team assists with transferring prior medical records.' },
      { question: 'Can I request urgent same-week visits?', answer: 'We reserve daily clinical slots for acute visits and lab follow-ups so established and new patients are seen promptly.' },
    ],
    aboutNarrative: 'Built around thoughtful clinical listening, timely access, and clear preventive health guidance.',
  },

  'Law Firm': {
    industry: 'Law Firm',
    audience: 'Individuals and businesses needing trusted legal counsel and case evaluations',
    primaryGoal: 'Capture confidential case consultation inquiries',
    recommendedConcept: 'luxury_editorial',
    accentOverride: { primaryColor: '#1E293B', accentColor: '#9A6B32' },
    heroEyebrow: 'Strategic Counsel & Client Advocacy',
    heroHeadline: (biz, city) => `Experienced Legal Counsel & Dedicated Advocacy in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} advises individuals, families, and businesses throughout ${city} with meticulous case preparation, direct attorney communication, and clear legal strategy.`,
    primaryCta: 'Request Confidential Consultation',
    secondaryCta: 'Practice Areas',
    trustHighlights: [
      { value: 'Confidential', label: 'Private Case Review' },
      { value: 'Direct Access', label: 'Attorney-Led Strategy' },
      { value: 'Clear Fees', label: 'Transparent Engagements' },
      { value: 'Prepared', label: 'Thorough Case Research' },
    ],
    coreServices: [
      { title: 'Business & Commercial Counsel', description: 'Entity structuring, commercial contracts, lease reviews, and dispute resolution.', tag: 'Business' },
      { title: 'Real Estate & Property Transactions', description: 'Title issues, purchase agreements, easement negotiations, and commercial closings.', tag: 'Real Estate' },
      { title: 'Civil Litigation & Dispute Advocacy', description: 'Disciplined pre-trial preparation, negotiation, and courtroom representation.', tag: 'Litigation' },
      { title: 'Estate Planning & Probate Guidance', description: 'Wills, revocable trusts, powers of attorney, and thoughtful family succession plans.', tag: 'Estates' },
    ],
    processSteps: [
      { title: 'Confidential Inquiry', description: 'Submit basic contact details via our private intake form.' },
      { title: 'Conflict Check & Scheduling', description: 'Our office confirms compatibility and sets your consultation.' },
      { title: 'Attorney Case Assessment', description: 'Review facts, timelines, risks, and practical legal options.' },
      { title: 'Clear Engagement Scope', description: 'Understand fee structure and next steps before retaining counsel.' },
    ],
    pricingPackages: [
      { name: 'Initial Legal Consultation', audience: 'Case & options evaluation', priceLabel: 'By Appointment', cadence: 'confidential review', summary: 'Focused discussion of your matter with an attorney to map immediate steps and strategy.', limits: ['Conflict screening included', 'Document overview', 'Clear representation scope'], ctaLabel: 'Request Case Review' },
    ],
    faqs: [
      { question: 'Does submitting the website form create an attorney-client relationship?', answer: 'No. Submitting an inquiry schedules a confidential review and conflict check. Formal representation begins only upon signing a written engagement agreement.' },
      { question: 'What should I prepare before my initial legal consultation?', answer: 'Bring relevant agreements, correspondence, notices, and a concise timeline so our team can evaluate options efficiently.' },
    ],
    aboutNarrative: 'Combining rigorous legal preparation with clear, responsive communication for local clients and business owners.',
  },

  'Real Estate': {
    industry: 'Real Estate',
    audience: 'Local home buyers, sellers, and investors looking for neighborhood representation',
    primaryGoal: 'Capture home valuation requests and buyer/seller consultations',
    recommendedConcept: 'luxury_editorial',
    accentOverride: { primaryColor: '#191714', accentColor: '#9A6B32' },
    heroEyebrow: 'Residential Advisory & Property Representation',
    heroHeadline: (biz, city) => `Thoughtful Neighborhood Representation Across ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} guides ${city} buyers and sellers with hyper-local pricing intelligence, architectural staging preparation, and skilled contract negotiation.`,
    primaryCta: 'Request Home Valuation',
    secondaryCta: 'Buyer & Seller Guide',
    trustHighlights: [
      { value: 'Hyper-Local', label: 'Street-Level Pricing Data' },
      { value: 'Editorial', label: 'Listing Media & Staging' },
      { value: 'Protected', label: 'Inspection & Contract Advocacy' },
      { value: 'Private', label: 'Off-Market Network Access' },
    ],
    coreServices: [
      { title: 'Seller Listing Preparation & Marketing', description: 'Pre-listing improvements, editorial photography, pricing strategy, and qualified buyer tours.', tag: 'Sellers' },
      { title: 'Buyer Representation & Neighborhood Tours', description: 'School/commute analysis, comparable comps, and strong offer structuring.', tag: 'Buyers' },
      { title: 'Relocation & Architectural Homes', description: 'Concierge guidance for executives and families moving into key metro neighborhoods.', tag: 'Relocation' },
      { title: 'Accurate Property Valuation Briefs', description: 'Custom comparative market assessments grounded in condition and recent closings.', tag: 'Valuation' },
    ],
    processSteps: [
      { title: 'Strategy Consultation', description: 'Align on timing, target neighborhoods, and financial goals.' },
      { title: 'Market & Pricing Brief', description: 'Examine active inventory, absorption rate, and micro-market comps.' },
      { title: 'Preparation & Launch', description: 'Execute staging, media capture, or targeted property touring.' },
      { title: 'Negotiation Through Closing', description: 'Navigate inspections, appraisals, and title cleanly to keys in hand.' },
    ],
    pricingPackages: [
      { name: 'Complimentary Market Valuation', audience: 'Homeowners considering selling', priceLabel: 'Complimentary', cadence: 'custom neighborhood brief', summary: 'Detailed comp analysis plus specific pre-market improvements that maximize net proceeds.', limits: ['Comparable sales report', 'Staging ROI recommendations', 'Timing strategy call'], ctaLabel: 'Request Valuation' },
    ],
    faqs: [
      { question: 'How far in advance should we meet before listing our home?', answer: 'Meeting 4 to 8 weeks early gives us time to prioritize high-ROI prep, schedule editorial photography when landscaping looks best, and time the market cleanly.' },
      { question: 'Do you handle private pre-market neighborhood outreach?', answer: 'Yes. We pair editorial launch marketing with direct buyer outreach and pricing analytics tailored to micro-neighborhood demand.' },
    ],
    aboutNarrative: 'Grounded in neighborhood market fluency, honest pricing advice, and steady negotiation from first tour to closing table.',
  },

  Cleaning: {
    industry: 'Cleaning',
    audience: 'Busy households and offices seeking recurring housekeeping or deep/move-out resets',
    primaryGoal: 'Generate instant quote requests and recurring booking inquiries',
    recommendedConcept: 'modern_minimal',
    accentOverride: { primaryColor: '#064E3B', accentColor: '#10B981' },
    heroEyebrow: 'Residential Deep Cleaning & Recurring Care',
    heroHeadline: (biz, city) => `Consistent, Detailed Home & Office Cleaning in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} sends vetted, detail-focused teams with non-toxic solutions and HEPA vacuums across ${city}—so you come home to quiet, spotless rooms every week.`,
    primaryCta: 'Get Instant Cleaning Quote',
    secondaryCta: 'See Cleaning Checklist',
    trustHighlights: [
      { value: '50-Point', label: 'Room-by-Room Checklist' },
      { value: 'Supplies', label: 'HEPA & Eco Solutions Included' },
      { value: 'Vetted Teams', label: 'Background Checked Staff' },
      { value: '24-Hour', label: 'Re-Clean Promise' },
    ],
    coreServices: [
      { title: 'Weekly & Bi-Weekly Housekeeping', description: 'Consistent maintenance of kitchens, baths, bedrooms, and high-touch surfaces.', tag: 'Recurring' },
      { title: 'Top-to-Bottom Deep Resets', description: 'Baseboards, cabinet fronts, light fixtures, window tracks, and tile grout attention.', tag: 'Deep Clean' },
      { title: 'Move-In / Move-Out Turnovers', description: 'Inside ovens, refrigerators, closets, and drawers for seamless handovers.', tag: 'Move-Out' },
      { title: 'Small Office & Studio Care', description: 'Quiet after-hours sanitization for clinics, law offices, and studios.', tag: 'Commercial' },
    ],
    processSteps: [
      { title: 'Share Home Size', description: 'Tell us bedroom/bathroom count and focus areas in 60 seconds.' },
      { title: 'Receive Clear Estimate', description: 'Transparent flat pricing with no hidden supply surcharges.' },
      { title: 'Equipped Team Arrival', description: 'Fresh color-coded microfiber cloths and HEPA vacuums every visit.' },
      { title: 'Walkthrough Satisfaction', description: 'Spot anything missed within 24 hours and we return to fix it.' },
    ],
    pricingPackages: [
      { name: 'Recurring Maintenance', audience: 'Weekly or bi-weekly homes', priceLabel: 'Custom Rate', cadence: 'per visit', summary: 'Predictable upkeep keeping kitchens, baths, and floors consistently fresh.', limits: ['Same preferred crew', 'All eco supplies included', 'Flexible rescheduling'], ctaLabel: 'Quote Recurring Care' },
      { name: 'First-Time Deep Reset', audience: 'Seasonal refresh or reset', priceLabel: 'Custom Rate', cadence: 'flat home quote', summary: 'Extra time dedicated to buildup on baseboards, trim, showers, and appliances.', featured: true, limits: ['Baseboards & door frames', 'Bath tile & glass descaling', 'Kitchen degrease detail'], ctaLabel: 'Book Deep Clean' },
    ],
    faqs: [
      { question: 'Do I need to supply cleaning products or vacuums?', answer: 'No. Our teams bring commercial HEPA vacuums, clean color-coded cloths, and surface-safe eco solutions.' },
      { question: 'Can I customize recurring visit priorities?', answer: 'Yes. Your checklist notes are saved with your schedule so every crew knows which rooms or finishes need special care.' },
    ],
    aboutNarrative: 'Focused on dependable arrival windows, careful treatment of delicate surfaces, and consistent checklist quality.',
  },

  'Auto Repair': {
    industry: 'Auto Repair',
    audience: 'Local drivers looking for honest diagnostics, brakes, maintenance, and engine repair',
    primaryGoal: 'Book shop drop-offs and digital vehicle inspection appointments',
    recommendedConcept: 'bold_conversion',
    accentOverride: { primaryColor: '#0F172A', accentColor: '#DC2626' },
    heroEyebrow: 'Independent Mechanical Diagnostics & Maintenance',
    heroHeadline: (biz, city) => `Honest Auto Diagnostics & Master Mechanical Care in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} keeps ${city} drivers safe on the road with digital photo vehicle inspections sent directly to your phone before any repair is authorized.`,
    primaryCta: 'Schedule Shop Appointment',
    secondaryCta: 'View Mechanical Services',
    trustHighlights: [
      { value: 'Photo First', label: 'Digital Inspection Reports' },
      { value: 'Factory Spec', label: 'OEM-Grade Fluids & Parts' },
      { value: 'Clear Priority', label: 'Safety vs Future Watchlist' },
      { value: 'Written', label: 'Parts & Labor Warranty' },
    ],
    coreServices: [
      { title: 'Check Engine & Electrical Diagnostics', description: 'Factory-level oscilloscope and scan testing to find root causes instead of guessing parts.', tag: 'Diagnostics' },
      { title: 'Brakes, Suspension & Steering', description: 'Ceramic pads, rotors, hydraulic flushes, struts, and alignment-ready repairs.', tag: 'Safety' },
      { title: 'Factory Scheduled 30k/60k/90k Service', description: 'Synthetic oil, transmission, coolant, and differential maintenance preserving factory warranty.', tag: 'Maintenance' },
      { title: 'AC Service & Cooling Systems', description: 'Leak dye testing, compressors, radiators, and thermostat assembly replacement.', tag: 'Climate' },
    ],
    processSteps: [
      { title: 'Book Drop-Off Slot', description: 'Reserve morning drop-off or key-box check-in online.' },
      { title: 'Digital Inspection Sent to Phone', description: 'Review clear technician photos of worn vs healthy components.' },
      { title: 'Approve Only What You Need', description: 'Clear distinction between urgent safety items and future maintenance.' },
      { title: 'Road-Tested Handover', description: 'Repairs verified on road test with clear invoice breakdown.' },
    ],
    pricingPackages: [
      { name: 'Synthetic Oil & Digital Check', audience: 'Routine vehicle protection', priceLabel: 'Service Special', cadence: 'OEM spec oil + filter', summary: 'Full synthetic service paired with a 40-point photo under-hood and undercarriage report.', limits: ['OEM grade filter', 'Fluid top-off & tire check', 'Photos texted to phone'], ctaLabel: 'Book Service' },
      { name: 'Computerized Diagnostic', audience: 'Warning lights & drivability', priceLabel: 'Diagnostic Bay', cadence: 'pinpoint testing', summary: 'Dedicated diagnostic hour with live data capture rather than simple code clearing.', featured: true, limits: ['Live sensor testing', 'Written root-cause summary', 'Upfront repair estimate'], ctaLabel: 'Book Diagnostic' },
    ],
    faqs: [
      { question: 'Why do you send photos with every vehicle inspection?', answer: 'Showing you actual measurements and photos of brake pads, belts, and fluid leaks lets you make informed maintenance decisions with zero guesswork.' },
      { question: 'Do you approve all repair estimates before work starts?', answer: 'Always. You receive an itemized digital estimate and approve only the work you want completed.' },
    ],
    aboutNarrative: 'An independent repair shop built on diagnostic accuracy, OEM-grade components, and total transparency.',
  },

  Restaurant: {
    industry: 'Restaurant',
    audience: 'Local diners, date-night guests, families, and private dining planners',
    primaryGoal: 'Drive table reservations, private event inquiries, and direct visits',
    recommendedConcept: 'luxury_editorial',
    accentOverride: { primaryColor: '#1C1917', accentColor: '#B45309' },
    heroEyebrow: 'Neighborhood Kitchen & Wood-Fired Dining',
    heroHeadline: (biz, city) => `Seasonal Craft Kitchen & Warm Hospitality in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} brings locally sourced seasonal plates, curated cellar pours, and intimate evening dining to the heart of ${city}.`,
    primaryCta: 'Reserve a Table',
    secondaryCta: 'Explore Seasonal Menu',
    trustHighlights: [
      { value: 'Seasonal', label: 'Locally Sourced Produce' },
      { value: 'Wood-Fired', label: 'Daily Scratch Kitchen' },
      { value: 'Private Room', label: 'Group Dining & Events' },
      { value: 'Curated', label: 'Cellar & Craft Cocktails' },
    ],
    coreServices: [
      { title: 'Dinner Service & Tasting Plates', description: 'Hand-rolled pastas, hearth-roasted entrees, and market vegetables updated seasonally.', tag: 'Dinner' },
      { title: 'Weekend Brunch & Patisserie', description: 'Sunlit morning service with house-baked sourdough, espresso, and seasonal classics.', tag: 'Brunch' },
      { title: 'Private Dining & Receptions', description: 'Custom seated menus and dedicated service for anniversaries, team dinners, and celebrations.', tag: 'Events' },
      { title: 'Cellar Pairings & Zero-Proof Botanicals', description: 'Old-world wines alongside seasonal house-infused cocktails and non-alcoholic pairings.', tag: 'Beverage' },
    ],
    processSteps: [
      { title: 'Choose Your Table', description: 'Select main dining room, hearth counter, or courtyard seating.' },
      { title: 'Dietary Notes', description: 'Flag allergies or special occasions in advance for our kitchen.' },
      { title: 'Unrushed Evening', description: 'Enjoy warm service paced naturally around conversation.' },
      { title: 'Private Event Inquiries', description: 'Request tailored menus for parties of 10 to 40 guests.' },
    ],
    pricingPackages: [
      { name: 'A La Carte Evening Dining', audience: 'Tue–Sun · 5:00 PM – 10:00 PM', priceLabel: 'Reservations Open', cadence: 'walk-ins welcome at bar', summary: 'Full seasonal menu featuring starters, handmade pastas, and hearth-fired mains.', limits: ['Dietary accommodations available', 'Full cellar list', 'Courtyard seating'], ctaLabel: 'Request Table' },
      { name: 'Private Dining Experience', audience: 'Parties of 10–36 guests', priceLabel: 'Custom Prix Fixe', cadence: 'dedicated dining space', summary: 'Multi-course family-style or plated menus tailored with beverage pairings.', featured: true, limits: ['Custom printed menus', 'Dedicated sommelier & server', 'AV discreetly available'], ctaLabel: 'Inquire for Events' },
    ],
    faqs: [
      { question: 'Can you accommodate vegetarian or gluten-free guests?', answer: 'Yes. Note dietary preferences in your reservation inquiry and our kitchen team will prepare dedicated accommodations safely.' },
      { question: 'Do you host private dining or group celebrations?', answer: 'Yes. Submit your preferred date and party size through our inquiry form to coordinate custom seasonal menus.' },
    ],
    aboutNarrative: 'A neighborhood dining room devoted to honest seasonal ingredients, hearth cooking, and attentive hospitality.',
  },

  'Salon & Spa': {
    industry: 'Salon & Spa',
    audience: 'Local guests booking hair artistry, color, facials, and restorative spa treatments',
    primaryGoal: 'Book studio appointments and bridal/spa consultation requests',
    recommendedConcept: 'luxury_editorial',
    accentOverride: { primaryColor: '#292524', accentColor: '#9A6B32' },
    heroEyebrow: 'Architectural Hair Studio & Botanical Spa',
    heroHeadline: (biz, city) => `Bespoke Hair Artistry & Restorative Spa Care in ${city}`,
    heroSubheadline: (biz, city) =>
      `${biz} pairs precision cutting, lived-in dimensional color, and tranquil skin rituals in an unhurried ${city} sanctuary.`,
    primaryCta: 'Book Studio Visit',
    secondaryCta: 'View Treatment Menu',
    trustHighlights: [
      { value: '1-on-1', label: 'Unhurried Consultations' },
      { value: 'Botanical', label: 'Clean Bond-Safe Formulas' },
      { value: 'Custom', label: 'Tailored Color & Skin Plans' },
      { value: 'Serene', label: 'Quiet Sanctuary Setting' },
    ],
    coreServices: [
      { title: 'Precision Haircuts & Styling', description: 'Dry and wet architectural shaping designed to grow out effortlessly between visits.', tag: 'Hair Design' },
      { title: 'Lived-In Dimensional Color & Gloss', description: 'Low-ammonia balayage, root melts, and bond-building gloss treatments.', tag: 'Color Studio' },
      { title: 'Custom Botanical Facials & Dermaplaning', description: 'Barrier-restoring skin therapies tailored to hydration, tone, and clarity.', tag: 'Skin Spa' },
      { title: 'Bridal & Editorial Event Styling', description: 'In-studio private suite bookings and customized trial appointments.', tag: 'Bridal' },
    ],
    processSteps: [
      { title: 'Select Service Category', description: 'Request a color consultation, haircut, or facial window online.' },
      { title: 'Personal Style Brief', description: 'Discuss hair texture, maintenance cadence, and inspiration.' },
      { title: 'Relaxing Studio Session', description: 'Enjoy organic tea, warm towels, and dedicated one-on-one attention.' },
      { title: 'Home Care Plan', description: 'Simple maintenance tips without pushy product pitches.' },
    ],
    pricingPackages: [
      { name: 'Signature Cut & Botanical Blowout', audience: 'Precision shaping & finish', priceLabel: 'From $95', cadence: '60-minute session', summary: 'Includes thorough consultation, scalp massage wash, precision cut, and styled finish.', limits: ['Tailored to texture', 'Bond-protecting wash', 'Styling tips included'], ctaLabel: 'Book Cut' },
      { name: 'Dimensional Color & Bond Gloss', audience: 'Natural grow-out color', priceLabel: 'From $240', cadence: 'custom session', summary: 'Hand-painted dimension paired with custom gloss toning and bond-repair mask.', featured: true, limits: ['Custom formula log', 'Olaplex/bond care', 'Precision trim optional'], ctaLabel: 'Book Color Session' },
      { name: 'Restorative Skin Facial', audience: 'Hydration & barrier renewal', priceLabel: 'From $145', cadence: '75-minute ritual', summary: 'Gentle enzymatic exfoliation, lymphatic massage, LED therapy, and calming mask.', limits: ['Customized active serums', 'Neck & shoulder massage', 'Zero harsh downtime'], ctaLabel: 'Book Facial' },
    ],
    faqs: [
      { question: 'What should I book if I am unsure which color service I need?', answer: 'Request a New Guest Color Consultation—we assess your hair history and desired maintenance schedule before locking in timing and pricing.' },
      { question: 'How far in advance should I reserve weekend appointments?', answer: 'We recommend booking 1 to 2 weeks ahead for Friday and Saturday studio windows through our online scheduler.' },
    ],
    aboutNarrative: 'An intimate studio space designed for unhurried craft, clean botanical formulas, and effortless everyday style.',
  },
};

export function slugifyStudioText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 56);
}

export function resolveTokensForConcept(
  conceptId: DesignConceptId,
  industry: WebsiteIndustry,
): DesignTokens {
  const base = { ...DESIGN_CONCEPT_PRESETS[conceptId].tokens };
  const strategy = INDUSTRY_INTELLIGENCE[industry];
  if (strategy?.accentOverride && conceptId !== 'luxury_editorial') {
    base.primaryColor = strategy.accentOverride.primaryColor;
    base.accentColor = strategy.accentOverride.accentColor;
  }
  return base;
}

export function buildThreeConceptsForRequest(params: {
  businessName: string;
  city: string;
  industry: WebsiteIndustry;
  customGoal?: string;
}): DesignConceptProposal[] {
  const strategy = INDUSTRY_INTELLIGENCE[params.industry] || INDUSTRY_INTELLIGENCE.Roofing;
  const photos = selectPhotographyForIndustry(params.industry);
  const biz = params.businessName.trim() || `${params.city} ${params.industry}`;
  const city = params.city.trim() || 'Austin, TX';

  const concepts: DesignConceptId[] = [
    'luxury_editorial',
    'modern_minimal',
    'bold_conversion',
  ];

  return concepts.map((conceptId) => {
    const preset = DESIGN_CONCEPT_PRESETS[conceptId];
    const tokens = resolveTokensForConcept(conceptId, params.industry);

    let headline = strategy.heroHeadline(biz, city);
    let subheadline = strategy.heroSubheadline(biz, city);
    let ctaLabel = strategy.primaryCta;

    if (conceptId === 'luxury_editorial') {
      headline = `${biz}: Architectural ${params.industry} Craftsmanship in ${city}`;
      subheadline = `Bespoke execution, refined material selection, and personal project stewardship for discerning ${city} clients.`;
      ctaLabel = 'Request Private Consultation';
    } else if (conceptId === 'modern_minimal') {
      headline = `Trusted ${params.industry} Specialists Serving ${city}`;
      subheadline = `Transparent scopes, reliable scheduling, and clean craftsmanship tailored to your property.`;
      ctaLabel = strategy.primaryCta;
    } else {
      headline = strategy.heroHeadline(biz, city);
      subheadline = `Fast local scheduling across ${city} with upfront written estimates before work begins.`;
      ctaLabel = strategy.primaryCta;
    }

    return {
      conceptId,
      label: preset.label,
      tagline: preset.tagline,
      visualDirection: preset.visualDirection,
      typographySummary: preset.typographySummary,
      layoutStrategy: preset.layoutStrategy,
      conversionApproach:
        conceptId === 'bold_conversion'
          ? 'Embedded above-the-fold quote form, sticky click-to-call header, and step-by-step assurance.'
          : conceptId === 'luxury_editorial'
            ? 'Editorial portfolio showcase, quiet architectural inquiry flow, and consultation scheduling.'
            : 'Balanced capability bento grid, transparent service packages, and structured booking intake.',
      designTokens: tokens,
      heroPreview: {
        eyebrow: strategy.heroEyebrow,
        headline,
        subheadline,
        ctaLabel,
        imageUrl: photos.hero.url,
        imageAlt: photos.hero.alt,
      },
      recommendedPages: [
        { pageType: 'HOME', title: 'Home', slug: 'home', summary: 'Hero, capabilities, proof & conversion intake' },
        { pageType: 'SERVICES', title: 'Services', slug: 'services', summary: 'Detailed capabilities, packages & FAQs' },
        { pageType: 'PROJECTS', title: 'Projects', slug: 'projects', summary: 'Visual showcase & craftsmanship details' },
        { pageType: 'ABOUT', title: 'About', slug: 'about', summary: 'Company standards, team approach & service area' },
        { pageType: 'CONTACT', title: 'Contact', slug: 'contact', summary: 'Direct quote request, booking & service map' },
      ],
    };
  });
}

export interface GeneratedWebsiteBlueprint {
  name: string;
  slug: string;
  industry: WebsiteIndustry;
  designConcept: DesignConceptId;
  designTokens: DesignTokens;
  navigation: WebsiteNavItem[];
  footerConfig: WebsiteFooterConfig;
  seoDefaults: WebsiteSeoDefaults;
  pages: Array<{
    pageType: PageType;
    title: string;
    slug: string;
    isHomePage: boolean;
    sortOrder: number;
    seo: {
      metaTitle: string;
      metaDescription: string;
      ogTitle: string;
      ogDescription: string;
      canonicalPath: string;
      noIndex: boolean;
    };
    sections: StudioSection[];
  }>;
}

export function buildDemoPropertiesForCity(city: string): StudioPropertyItem[] {
  const isMombasa = /mombasa/i.test(city);
  return [
    {
      id: 'prop-1',
      name: isMombasa ? 'The Coral Ridge Ocean Villa' : 'The Palisades Oceanfront Villa',
      location: isMombasa ? 'Nyali, Mombasa' : `${city} Coastal Ridge`,
      priceKes: 65000000,
      priceFormatted: 'KES 65,000,000',
      status: 'For Sale',
      propertyType: 'Villa',
      bedrooms: 5,
      bathrooms: 5.5,
      sqft: 6200,
      description:
        'Stunning cliffside coastal estate boasting an infinity-edge swimming pool overlooking the turquoise Indian Ocean, expansive outdoor coral-stone entertaining terraces, private staff quarters, and manicured tropical palms.',
      imageUrl: '/src/assets/images/luxury_villa_mombasa_1796940894189.jpg',
      imageGallery: [
        '/src/assets/images/luxury_villa_mombasa_1796940894189.jpg',
        '/src/assets/images/luxury_penthouse_interior_1796940906881.jpg',
        '/src/assets/images/coastal_waterfront_residence_1796940918361.jpg',
      ],
      features: [
        'Infinity Swimming Pool',
        'Direct Ocean Views',
        'Gated Security & CCTV',
        'Solar Water Heating',
        'Private Staff Quarters',
      ],
    },
    {
      id: 'prop-2',
      name: isMombasa ? 'Bamburi Beachfront Penthouse' : 'The Horizon Sky Penthouse',
      location: isMombasa ? 'Bamburi Beach, Mombasa' : `${city} Waterfront`,
      priceKes: 38000000,
      priceFormatted: 'KES 38,000,000',
      status: 'For Sale',
      propertyType: 'Penthouse',
      bedrooms: 4,
      bathrooms: 4,
      sqft: 3850,
      description:
        'Bespoke top-floor penthouse with private biometric lift access, wrap-around sunset balcony, double-height ceilings with custom Italian brass accents, and uninterrupted coastal panoramas.',
      imageUrl: '/src/assets/images/luxury_penthouse_interior_1796940906881.jpg',
      imageGallery: [
        '/src/assets/images/luxury_penthouse_interior_1796940906881.jpg',
        '/src/assets/images/luxury_villa_mombasa_1796940894189.jpg',
        '/src/assets/images/renovation_kitchen_hero_1796890021654.jpg',
      ],
      features: [
        'Private Elevator Entry',
        'Wrap-around Balcony',
        'High-speed Fiber',
        'Imported Kitchen Fixtures',
        'Direct Beach Access',
      ],
    },
    {
      id: 'prop-3',
      name: isMombasa ? 'Tudor Creek Executive Waterfront Residence' : 'Harbor View Executive Residence',
      location: isMombasa ? 'Tudor Creek, Mombasa' : `${city} Bay`,
      priceKes: 48000000,
      priceFormatted: 'KES 48,000,000',
      status: 'For Sale',
      propertyType: 'Beachfront',
      bedrooms: 4,
      bathrooms: 4.5,
      sqft: 4500,
      description:
        'Rare deepwater-facing residence with private boat slip, private illuminated boardwalk, lush tropical palm gardens, and serene protected creek views.',
      imageUrl: '/src/assets/images/coastal_waterfront_residence_1796940918361.jpg',
      imageGallery: [
        '/src/assets/images/coastal_waterfront_residence_1796940918361.jpg',
        '/src/assets/images/luxury_villa_mombasa_1796940894189.jpg',
        '/src/assets/images/renovation_bath_detail_1796890021598.jpg',
      ],
      features: [
        'Private Boat Dock',
        'Backup Generator',
        'Perimeter Wall & Electric Fence',
        'Double Garage',
        'Lush Gardens',
      ],
    },
    {
      id: 'prop-4',
      name: isMombasa ? 'Shanzu Palms Luxury Coastal Apartment' : 'Emerald Palms Luxury Suite',
      location: isMombasa ? 'Shanzu, Mombasa' : `${city} North Shore`,
      priceKes: 22000000,
      priceFormatted: 'KES 22,000,000',
      status: 'For Sale',
      propertyType: 'Apartment',
      bedrooms: 3,
      bathrooms: 3,
      sqft: 2150,
      description:
        'Architecturally designed resort-style apartment inside an exclusive community featuring Olympic swimming pool, fully equipped fitness club, and manicured landscaped grounds.',
      imageUrl: '/src/assets/images/renovation_kitchen_hero_1796890021654.jpg',
      imageGallery: [
        '/src/assets/images/renovation_kitchen_hero_1796890021654.jpg',
        '/src/assets/images/renovation_bath_detail_1796890021598.jpg',
        '/src/assets/images/cleaning_residential_living_1796937320206.jpg',
      ],
      features: [
        'Resort Swimming Pool',
        'Gym & Clubhouse',
        'Borehole Water Backup',
        'Covered Parking',
        '24/7 Security',
      ],
    },
    {
      id: 'prop-5',
      name: isMombasa ? 'Old Nyali Links Golf Estate' : 'Fairway Greens Executive Home',
      location: isMombasa ? 'Old Nyali, Mombasa' : `${city} Golf District`,
      priceKes: 250000,
      priceFormatted: 'KES 250,000 / mo',
      status: 'For Rent',
      propertyType: 'Villa',
      bedrooms: 4,
      bathrooms: 4,
      sqft: 4000,
      description:
        'Exclusive long-term rental bordering the golf course fairway. Features private pool, mature frangipani trees, detached 2-room staff quarters, and dedicated office study.',
      imageUrl: '/src/assets/images/home_services_exterior_1796890022002.jpg',
      imageGallery: [
        '/src/assets/images/home_services_exterior_1796890022002.jpg',
        '/src/assets/images/cleaning_residential_living_1796937320206.jpg',
        '/src/assets/images/renovation_bath_detail_1796890021598.jpg',
      ],
      features: [
        'Fairway Access',
        'Private Pool',
        'Detached Staff Quarter',
        'High Perimeter Security',
        'Pet Friendly',
      ],
    },
    {
      id: 'prop-6',
      name: isMombasa ? 'English Point Marina Serviced Suite' : 'The Harbor Marina Suite',
      location: isMombasa ? 'Mkomani, Mombasa' : `${city} Marina`,
      priceKes: 180000,
      priceFormatted: 'KES 180,000 / mo',
      status: 'For Rent',
      propertyType: 'Apartment',
      bedrooms: 2,
      bathrooms: 2,
      sqft: 1450,
      description:
        'Turnkey fully-serviced marina suite with stunning harbor views across Old Town Mombasa, access to world-class restaurants, marina boardwalk, and concierge desk.',
      imageUrl: '/src/assets/images/cleaning_residential_living_1796937320206.jpg',
      imageGallery: [
        '/src/assets/images/cleaning_residential_living_1796937320206.jpg',
        '/src/assets/images/renovation_kitchen_hero_1796890021654.jpg',
        '/src/assets/images/coastal_waterfront_residence_1796940918361.jpg',
      ],
      features: [
        'Marina Boardwalk',
        'Turnkey Furnished',
        'Concierge & Room Service',
        'Infinity Sea Pool',
        'Underground Parking',
      ],
    },
  ];
}

export function generateMultiPageWebsiteBlueprint(params: {
  businessName: string;
  city: string;
  industry: WebsiteIndustry;
  designConcept: DesignConceptId;
  phone?: string;
  email?: string;
  address?: string;
  whatsappNumber?: string;
  serviceAreas?: string[];
  requestedServices?: string[];
  includeGoogleMap?: boolean;
  realTestimonials?: Array<{ quote: string; authorName: string; authorContext: string }>;
  offer?: string;
  ctaLabel?: string;
  customColors?: {
    primaryColor?: string;
    accentColor?: string;
    contrastBgColor?: string;
    backgroundColor?: string;
    surfaceColor?: string;
  };
  requestedPages?: string[];
}): GeneratedWebsiteBlueprint {
  const strategy = INDUSTRY_INTELLIGENCE[params.industry] || INDUSTRY_INTELLIGENCE.Roofing;
  const photos = selectPhotographyForIndustry(params.industry);
  const baseTokens = resolveTokensForConcept(params.designConcept, params.industry);
  const tokens: DesignTokens = {
    ...baseTokens,
    ...(params.customColors?.primaryColor ? { primaryColor: params.customColors.primaryColor } : {}),
    ...(params.customColors?.accentColor ? { accentColor: params.customColors.accentColor } : {}),
    ...(params.customColors?.contrastBgColor ? { contrastBgColor: params.customColors.contrastBgColor } : {}),
    ...(params.customColors?.backgroundColor ? { backgroundColor: params.customColors.backgroundColor } : {}),
    ...(params.customColors?.surfaceColor ? { surfaceColor: params.customColors.surfaceColor } : {}),
  };

  const biz = params.businessName.trim() || `${params.city} ${params.industry}`;
  const city = params.city.trim() || 'Austin, TX';
  const phone = params.phone?.trim() || '';
  const email = params.email?.trim() || '';
  const address = params.address?.trim() || `${city} Service Area (Fictional Demo Address)`;
  const siteSlug = slugifyStudioText(`${biz}-${city}`) || 'local-business';

  const heroLayout =
    params.designConcept === 'luxury_editorial'
      ? 'editorial_split'
      : params.designConcept === 'modern_minimal'
        ? 'centered_minimal'
        : 'bold_capture';

  const servicesLayout =
    params.designConcept === 'luxury_editorial'
      ? 'numbered_list'
      : params.designConcept === 'modern_minimal'
        ? 'bento_asymmetric'
        : 'grid_cards';

  const pickPhotoForService = (title: string, idx: number) => {
    const lowerTitle = title.toLowerCase();
    const galleryPool = photos.gallery.length > 0 ? photos.gallery : [photos.hero, photos.secondary];
    if (params.industry === 'Cleaning') {
      if (lowerTitle.includes('sofa') || lowerTitle.includes('upholstery') || lowerTitle.includes('carpet')) {
        return (
          galleryPool.find((g) => g.url.includes('cleaning_sofa')) ||
          galleryPool[idx % galleryPool.length]
        );
      }
      if (lowerTitle.includes('office') || lowerTitle.includes('commercial')) {
        return (
          galleryPool.find((g) => g.url.includes('cleaning_office')) ||
          galleryPool[idx % galleryPool.length]
        );
      }
      if (lowerTitle.includes('deep') || lowerTitle.includes('kitchen') || lowerTitle.includes('move')) {
        return (
          galleryPool.find((g) => g.url.includes('cleaning_deep_kitchen')) ||
          galleryPool[idx % galleryPool.length]
        );
      }
      return (
        galleryPool.find((g) => g.url.includes('cleaning_residential')) ||
        galleryPool[idx % galleryPool.length]
      );
    }
    return galleryPool[idx % galleryPool.length];
  };

  const resolvedCoreServices =
    params.requestedServices && params.requestedServices.length > 0
      ? params.requestedServices.map((svcTitle, idx) => {
          const cleanSvc = svcTitle.trim();
          const lowerSvc = cleanSvc.toLowerCase();
          const matchedTemplate = strategy.coreServices.find((s) =>
            lowerSvc.split(/[\s/]+/).some((w) => w.length > 3 && s.title.toLowerCase().includes(w)),
          );
          const photo = pickPhotoForService(cleanSvc, idx);
          const inferredTag = lowerSvc.includes('office') || lowerSvc.includes('commercial')
            ? 'Commercial'
            : lowerSvc.includes('deep')
              ? 'Deep Care'
              : lowerSvc.includes('sofa') || lowerSvc.includes('upholstery')
                ? 'Upholstery'
                : lowerSvc.includes('move')
                  ? 'Turnover'
                  : lowerSvc.includes('residential') || lowerSvc.includes('home')
                    ? 'Residential'
                    : matchedTemplate?.tag || params.industry;

          return {
            title: cleanSvc,
            description:
              matchedTemplate?.description ||
              `Dedicated ${cleanSvc.toLowerCase()} delivered across ${city} with trained specialists, clear checklists, and upfront written estimates.`,
            tag: inferredTag,
            imageUrl: photo.url,
            imageAlt: `${cleanSvc} — ${photo.alt}`,
          };
        })
      : strategy.coreServices.map((s, idx) => {
          const photo = pickPhotoForService(s.title, idx);
          return {
            ...s,
            imageUrl: photo.url,
            imageAlt: `${s.title} — ${photo.alt}`,
          };
        });

  const testimonials =
    params.realTestimonials && params.realTestimonials.length > 0
      ? params.realTestimonials.map((t) => ({ ...t, isPlaceholder: false }))
      : [
          {
            quote: `Sample Testimonial (Fictional Demo): Punctual arrival, thorough ${resolvedCoreServices[0]?.title.toLowerCase() || params.industry.toLowerCase()}, and transparent communication from quote to completion in ${city}.`,
            authorName: 'Sample Homeowner Review',
            authorContext: `${city} · Sample Testimonial (Editable Placeholder)`,
            isPlaceholder: true,
          },
          {
            quote: `Sample Testimonial (Fictional Demo): We booked ${resolvedCoreServices[1]?.title.toLowerCase() || params.industry.toLowerCase()} with ${biz} and appreciated the upfront quote, spotless attention to detail, and responsive WhatsApp support.`,
            authorName: 'Sample Commercial Client',
            authorContext: `${city} · Sample Testimonial (Editable Placeholder)`,
            isPlaceholder: true,
          },
        ];

  const areaList =
    params.serviceAreas && params.serviceAreas.length > 0
      ? params.serviceAreas
      : [city, `Greater ${city.split(',')[0]}`, 'Surrounding Neighborhoods'];

  const homeHeadline = params.offer?.trim()
    ? params.offer.trim()
    : params.designConcept === 'luxury_editorial'
      ? `${biz} — Architectural ${params.industry} in ${city}`
      : strategy.heroHeadline(biz, city);
  const resolvedPrimaryCta = params.ctaLabel?.trim() || strategy.primaryCta;
  const demoProperties = buildDemoPropertiesForCity(city);

  const homeSections: StudioSection[] = [
    {
      id: 'sec-hero',
      type: 'hero',
      layout: heroLayout,
      eyebrow: strategy.heroEyebrow,
      heading: homeHeadline,
      subheading: strategy.heroSubheadline(biz, city),
      ctaLabel: resolvedPrimaryCta,
      ctaHref: '#quote-form',
      secondaryCtaLabel: strategy.secondaryCta,
      secondaryCtaHref: '#services',
      media: photos.hero,
      showFormWidget: params.designConcept === 'bold_conversion',
      spacing: params.designConcept === 'luxury_editorial' ? 'airy' : 'balanced',
      tone: params.designConcept === 'bold_conversion' ? 'contrast' : 'canvas',
    },
    {
      id: 'sec-trust',
      type: 'trust_bar',
      layout: 'compact_band',
      heading: `${biz} Standards`,
      stats: strategy.trustHighlights,
      spacing: 'compact',
      tone: 'surface',
    },
    ...(params.industry === 'Real Estate'
      ? [
          {
            id: 'sec-property-search',
            type: 'property_listings' as const,
            layout: 'grid_cards' as const,
            eyebrow: 'Exclusive Property Portfolio',
            heading: `Featured Prime Properties in ${city}`,
            subheading:
              'Search luxury coastal villas, beachfront residences, and executive apartments. Filter by price, property type, and bedrooms.',
            properties: demoProperties,
            spacing: 'airy' as const,
            tone: 'surface' as const,
          },
        ]
      : []),
    {
      id: 'sec-services',
      type: 'services',
      layout: servicesLayout,
      eyebrow: 'Core Capabilities',
      heading: `Specialized ${params.industry} Services`,
      subheading: `Thoughtful execution tailored for residential and commercial properties across ${city}.`,
      items: resolvedCoreServices.map((s) => ({
        title: s.title,
        description: s.description,
        tag: s.tag,
        imageUrl: s.imageUrl,
        imageAlt: s.imageAlt,
        ctaLabel: `Inquire About ${s.title}`,
        ctaHref: '#quote-form',
      })),
      spacing: 'balanced',
      tone: 'canvas',
    },
    {
      id: 'sec-about',
      type: 'about',
      layout: 'editorial_split',
      eyebrow: `About ${biz}`,
      heading: `Trusted Local ${params.industry} Specialists in ${city}`,
      body: `${strategy.aboutNarrative} Proudly serving ${city} homes and businesses with clear written quotes and reliable scheduling.`,
      media: photos.secondary,
      ctaLabel: resolvedPrimaryCta,
      ctaHref: '#quote-form',
      spacing: 'balanced',
      tone: 'surface',
    },
    {
      id: 'sec-gallery',
      type: 'gallery',
      layout: 'magazine_columns',
      eyebrow: 'Visual Reference',
      heading:
        params.designConcept === 'luxury_editorial'
          ? 'Craftsmanship & Material Direction'
          : 'Recent Work Aesthetics',
      subheading:
        'Illustrative industry photography. Upload your team’s real completed work photos inside the Studio Media tab.',
      gallery: photos.gallery,
      spacing: 'balanced',
      tone: 'canvas',
    },
    {
      id: 'sec-steps',
      type: 'steps',
      layout: 'numbered_list',
      eyebrow: 'Our Process',
      heading: 'How We Work With You',
      subheading: 'Predictable scheduling, clear written scopes, and attentive follow-through.',
      items: strategy.processSteps.map((st, idx) => ({
        title: `0${idx + 1}. ${st.title}`,
        description: st.description,
      })),
      spacing: 'balanced',
      tone: 'surface',
    },
    {
      id: 'sec-reviews',
      type: 'testimonials',
      layout: 'grid_cards',
      eyebrow: 'Client Feedback',
      heading: 'What Local Clients Share',
      subheading:
        params.realTestimonials && params.realTestimonials.length > 0
          ? 'Verified customer reviews synced from workspace reputation records.'
          : 'Sample testimonials (fictional demo content) — replace with genuine client reviews or sync Reputation.',
      testimonials,
      spacing: 'balanced',
      tone: 'canvas',
    },
    {
      id: 'sec-areas',
      type: 'service_areas',
      layout: 'compact_band',
      eyebrow: 'Service Coverage',
      heading: `Serving ${city} & Surrounding Communities`,
      subheading: `Local ${params.industry.toLowerCase()} dispatch and scheduling across ${city}.`,
      areas: areaList,
      spacing: 'compact',
      tone: 'surface',
    },
    ...(params.includeGoogleMap
      ? [
          {
            id: 'sec-map',
            type: 'location_map' as const,
            layout: 'editorial_split' as const,
            eyebrow: 'Service Location & Directions',
            heading: `Find ${biz} in ${city}`,
            subheading: `Serving clients across ${areaList.join(', ')} with direct phone and WhatsApp dispatch.`,
            mapQuery: city,
            areas: areaList,
            spacing: 'balanced' as const,
            tone: 'canvas' as const,
          },
        ]
      : []),
    {
      id: 'sec-faq',
      type: 'faq',
      layout: 'centered_minimal',
      eyebrow: 'Questions & Answers',
      heading: 'Frequently Asked Questions',
      faqs: strategy.faqs,
      spacing: 'balanced',
      tone: params.includeGoogleMap ? 'surface' : 'canvas',
    },
    {
      id: 'sec-lead',
      type: 'lead_form',
      layout: 'editorial_split',
      eyebrow: 'Request a Quote',
      heading: `Book or Request a Quote From ${biz}`,
      subheading: `Share your contact details, service needed, and preferred date below. Inquiries route directly into ${biz}'s CRM.`,
      ctaLabel: resolvedPrimaryCta,
      showFormWidget: true,
      showBookingWidget: true,
      areas: areaList,
      spacing: 'airy',
      tone: 'contrast',
    },
  ];

  const servicesSections: StudioSection[] = [
    {
      id: 'svc-hero',
      type: 'hero',
      layout: 'centered_minimal',
      eyebrow: `${biz} Services`,
      heading: `Complete ${params.industry} Capabilities in ${city}`,
      subheading: strategy.heroSubheadline(biz, city),
      ctaLabel: resolvedPrimaryCta,
      ctaHref: '#quote-form',
      media: photos.secondary,
      spacing: 'balanced',
      tone: 'surface',
    },
    {
      id: 'svc-list',
      type: 'services',
      layout: servicesLayout === 'numbered_list' ? 'numbered_list' : 'grid_cards',
      eyebrow: 'Scope Overview',
      heading: 'Every Service Backed by Clear Written Estimates',
      items: resolvedCoreServices.map((s) => ({
        title: s.title,
        description: s.description,
        tag: s.tag,
        imageUrl: s.imageUrl,
        imageAlt: s.imageAlt,
        ctaLabel: `Inquire About ${s.title}`,
        ctaHref: '#quote-form',
      })),
      spacing: 'balanced',
      tone: 'canvas',
    },
    {
      id: 'svc-pricing',
      type: 'pricing',
      layout: 'grid_cards',
      eyebrow: 'Transparent Engagement Options',
      heading: 'Service & Project Packages',
      subheading: 'Clear starting points tailored to your property needs after evaluation.',
      pricingTiers: strategy.pricingPackages,
      spacing: 'balanced',
      tone: 'surface',
    },
    {
      id: 'svc-form',
      type: 'lead_form',
      layout: 'editorial_split',
      eyebrow: 'Estimate Intake',
      heading: 'Book Your Evaluation or Service',
      showFormWidget: true,
      showBookingWidget: true,
      areas: areaList,
      spacing: 'balanced',
      tone: 'contrast',
    },
  ];

  const projectsSections: StudioSection[] = [
    {
      id: 'proj-hero',
      type: 'hero',
      layout: 'centered_minimal',
      eyebrow: params.industry === 'Real Estate' ? 'Exclusive Portfolio' : 'Portfolio & Workmanship',
      heading:
        params.industry === 'Real Estate'
          ? `Curated Luxury Properties in ${city}`
          : `${params.industry} Aesthetics & Quality Standards`,
      subheading:
        params.industry === 'Real Estate'
          ? 'Browse active listings with full specifications, photo galleries, and instant WhatsApp inquiry.'
          : `Click any project photo below to inspect full details, or upload your team's completed work in Studio Media.`,
      ctaLabel: params.industry === 'Real Estate' ? 'Schedule Private Viewing' : resolvedPrimaryCta,
      ctaHref: '#quote-form',
      spacing: 'compact',
      tone: 'surface',
    },
    ...(params.industry === 'Real Estate'
      ? [
          {
            id: 'proj-listings',
            type: 'property_listings' as const,
            layout: 'grid_cards' as const,
            eyebrow: 'Active Listings & Search',
            heading: 'Find Your Perfect Property in Mombasa',
            subheading:
              'Filter by location, price, property type, and bedrooms with instant WhatsApp viewing inquiries.',
            properties: demoProperties,
            spacing: 'airy' as const,
            tone: 'canvas' as const,
          },
        ]
      : [
          {
            id: 'proj-gallery',
            type: 'gallery' as const,
            layout: 'magazine_columns' as const,
            eyebrow: 'Visual Showcase',
            heading: 'Featured Work Architecture',
            gallery: photos.gallery,
            spacing: 'airy' as const,
            tone: 'canvas' as const,
          },
        ]),
    {
      id: 'proj-cta',
      type: 'lead_form',
      layout: 'editorial_split',
      eyebrow: params.industry === 'Real Estate' ? 'Private Viewing & Inquiries' : 'Start Your Scope',
      heading:
        params.industry === 'Real Estate'
          ? `Inquire or Schedule a Viewing with ${biz}`
          : `Ready to Plan Your ${city} Project?`,
      subheading:
        params.industry === 'Real Estate'
          ? 'Submit your property viewing request, buyer inquiry, or seller consultation directly below.'
          : `Connect directly with ${biz} for an honest assessment and written estimate.`,
      ctaLabel: params.industry === 'Real Estate' ? 'Request Property Viewing' : resolvedPrimaryCta,
      ctaHref: '#quote-form',
      showFormWidget: true,
      showBookingWidget: true,
      areas: areaList,
      spacing: 'balanced',
      tone: 'contrast',
    },
  ];

  const aboutSections: StudioSection[] = [
    {
      id: 'abt-hero',
      type: 'about',
      layout: 'editorial_split',
      eyebrow: `About ${biz}`,
      heading: `Built on Accountability & Care in ${city}`,
      body: `${strategy.aboutNarrative} Note: This workspace represents a fictional demo profile for ${biz}. Replace with verified company founding details, insurance certificates, and team bios before live launch.`,
      media: photos.secondary,
      ctaLabel: 'Meet With Our Team',
      ctaHref: '#quote-form',
      spacing: 'airy',
      tone: 'canvas',
    },
    {
      id: 'abt-areas',
      type: 'service_areas',
      layout: 'compact_band',
      eyebrow: 'Regional Coverage',
      heading: `Proudly Serving ${city} & Surrounding Communities`,
      subheading: 'Verify exact service neighborhoods and scheduling availability with our dispatch desk.',
      areas: areaList,
      spacing: 'balanced',
      tone: 'surface',
    },
    {
      id: 'abt-faq',
      type: 'faq',
      layout: 'centered_minimal',
      eyebrow: 'Working With Us',
      heading: 'Common Questions',
      faqs: strategy.faqs,
      spacing: 'balanced',
      tone: 'canvas',
    },
  ];

  const contactSections: StudioSection[] = [
    {
      id: 'cnt-form',
      type: 'lead_form',
      layout: 'editorial_split',
      eyebrow: 'Direct Dispatch & Booking',
      heading: `Contact ${biz}`,
      subheading: `Submit a quote request or book a time slot directly below. ${phone ? `Direct line: ${phone}.` : ''}`,
      showFormWidget: true,
      showBookingWidget: true,
      areas: areaList,
      spacing: 'airy',
      tone: 'canvas',
    },
    {
      id: 'cnt-map',
      type: 'location_map',
      layout: 'editorial_split',
      eyebrow: 'Service Area Map',
      heading: `Location & Service Coverage — ${city}`,
      subheading: `Connect directly with ${biz} serving ${areaList.join(', ')}.`,
      mapQuery: city,
      areas: areaList,
      spacing: 'balanced',
      tone: 'surface',
    },
  ];

  const buildCustomServicePage = (title: string, slug: string, sortOrder: number): GeneratedWebsiteBlueprint['pages'][number] => {
    const cleanTitle = title.replace(/\s+landing\s+page$/i, '').trim();
    const lowerTitle = cleanTitle.toLowerCase();
    const matchedService =
      strategy.coreServices.find((s) =>
        lowerTitle.split(/\s+/).some((w) => w.length > 3 && s.title.toLowerCase().includes(w)),
      ) || strategy.coreServices[0];

    let pageType: PageType = 'SERVICE_DETAIL';
    if (lowerTitle.includes('gallery') || lowerTitle.includes('project') || lowerTitle.includes('portfolio')) pageType = 'PROJECTS';
    else if (lowerTitle.includes('review') || lowerTitle.includes('testimonial')) pageType = 'TESTIMONIALS';
    else if (lowerTitle.includes('inspection') && lowerTitle.includes('free')) pageType = 'CUSTOM';
    else if (lowerTitle.includes('services') || lowerTitle === 'service' || lowerTitle === 'treatments') pageType = 'SERVICES';
    else if (lowerTitle.includes('faq') || lowerTitle.includes('question')) pageType = 'FAQ';
    else if (lowerTitle.includes('blog') || lowerTitle.includes('guide') || lowerTitle.includes('resource')) pageType = 'BLOG';
    else if (lowerTitle.includes('pricing') || lowerTitle.includes('packages') || lowerTitle.includes('plans')) pageType = 'CUSTOM';
    else if (lowerTitle.includes('team') || lowerTitle.includes('doctor') || lowerTitle.includes('staff') || lowerTitle.includes('specialist')) pageType = 'ABOUT';

    if (lowerTitle.includes('property') || lowerTitle.includes('listing')) {
      return {
        pageType: 'PROJECTS',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Explore luxury property listings, coastal villas, beachfront penthouses and executive residences in ${city} with ${biz}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Curated real estate listings in ${city} by ${biz}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'centered_minimal',
            eyebrow: 'Exclusive Portfolio',
            heading: cleanTitle,
            subheading: `Browse verified luxury residences, waterfront estates, and executive apartments across ${city}.`,
            ctaLabel: 'Schedule Private Viewing',
            ctaHref: '#quote-form',
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-listings`,
            type: 'property_listings',
            layout: 'grid_cards',
            eyebrow: 'Exclusive Portfolio',
            heading: 'Available Properties for Sale & Rent',
            subheading: 'Filter by location, price, property type, and bedrooms with instant WhatsApp viewing inquiries.',
            properties: demoProperties,
            spacing: 'airy',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Inquiry & Viewing Concierge',
            heading: 'Request a Private Viewing or Consultation',
            subheading: `Submit your property requirements or request a private walkthrough with ${biz}.`,
            ctaLabel: 'Schedule Property Viewing',
            ctaHref: '#quote-form',
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (lowerTitle.includes('pricing') || lowerTitle.includes('packages') || lowerTitle.includes('plans')) {
      return {
        pageType: 'CUSTOM',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Explore transparent ${params.industry.toLowerCase()} packages and estimate options from ${biz} in ${city}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Transparent ${params.industry.toLowerCase()} packages and quotes in ${city}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'centered_minimal',
            eyebrow: `${biz} Transparent Options`,
            heading: `${cleanTitle} & Service Packages`,
            subheading: `Clear written estimates tailored to your exact scope across ${city}.`,
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-pricing`,
            type: 'pricing',
            layout: 'grid_cards',
            eyebrow: 'Service Tiers',
            heading: `Flexible ${params.industry} Packages`,
            subheading: 'Final written pricing is confirmed following a thorough evaluation.',
            pricingTiers: strategy.pricingPackages,
            spacing: 'balanced',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Custom Estimate',
            heading: `Request Your Written Quote`,
            ctaLabel: resolvedPrimaryCta,
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (pageType === 'ABOUT') {
      return {
        pageType: 'ABOUT',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Meet the dedicated specialists behind ${biz} serving ${city}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Meet the ${biz} team in ${city}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-about`,
            type: 'about',
            layout: 'editorial_split',
            eyebrow: `${biz} · ${city}`,
            heading: `Meet Our ${params.industry} Specialists`,
            body: `${strategy.aboutNarrative} Note: This profile uses illustrative placeholder details—replace with verified practitioner bios and credentials before publishing.`,
            media: photos.secondary,
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            spacing: 'airy',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-trust`,
            type: 'trust_bar',
            layout: 'compact_band',
            heading: `${biz} Standards`,
            stats: strategy.trustHighlights,
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Connect With Us',
            heading: `Schedule With ${biz}`,
            ctaLabel: resolvedPrimaryCta,
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (pageType === 'FAQ') {
      return {
        pageType: 'FAQ',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Answers to common ${params.industry.toLowerCase()} questions for property owners in ${city}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Frequently asked questions for ${biz}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'centered_minimal',
            eyebrow: 'Answers & Guidance',
            heading: `${cleanTitle} About ${biz}`,
            subheading: `Helpful information before booking your ${params.industry.toLowerCase()} appointment in ${city}.`,
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-faq`,
            type: 'faq',
            layout: 'centered_minimal',
            eyebrow: 'Questions & Answers',
            heading: 'Frequently Asked Questions',
            faqs: strategy.faqs,
            spacing: 'balanced',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Still Have Questions?',
            heading: `Speak With Our ${city} Team`,
            ctaLabel: resolvedPrimaryCta,
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (pageType === 'BLOG') {
      return {
        pageType: 'BLOG',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Local ${params.industry.toLowerCase()} maintenance guides and insights from ${biz} in ${city}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Guides and local resources from ${biz}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'centered_minimal',
            eyebrow: `${city} Resource Hub`,
            heading: `${cleanTitle} & Practical Local Advice`,
            subheading: `Actionable guides prepared for ${city} residents and property owners.`,
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-guides`,
            type: 'services',
            layout: 'grid_cards',
            eyebrow: 'Featured Guides',
            heading: 'Planning & Care Checklists',
            items: resolvedCoreServices.map((s) => ({
              title: `${s.title}: What to Know First`,
              description: s.description,
              tag: 'Guide',
              ctaLabel: 'Ask a Specialist',
              ctaHref: '#quote-form',
            })),
            spacing: 'balanced',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Get Personalized Guidance',
            heading: `Request a Consultation With ${biz}`,
            ctaLabel: resolvedPrimaryCta,
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (pageType === 'TESTIMONIALS') {
      return {
        pageType: 'TESTIMONIALS',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} | ${biz} in ${city}`,
          metaDescription: `Read client feedback and sample testimonials for ${biz} serving ${city}.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Client feedback for ${biz} in ${city}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'centered_minimal',
            eyebrow: 'Client Reputation',
            heading: `${cleanTitle} for ${biz} in ${city}`,
            subheading:
              'Sample testimonials shown below for demonstration—sync real Google reviews anytime via the Reputation tab.',
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            spacing: 'compact',
            tone: 'surface',
          },
          {
            id: `sec-${slug}-list`,
            type: 'testimonials',
            layout: 'grid_cards',
            eyebrow: 'Feedback',
            heading: `Client Experiences Across ${city}`,
            subheading:
              params.realTestimonials && params.realTestimonials.length > 0
                ? 'Verified customer reviews synced from workspace reputation records.'
                : 'Sample Testimonials (Fictional Demo Data) — replace with verified customer reviews.',
            testimonials,
            spacing: 'balanced',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-form`,
            type: 'lead_form',
            layout: 'editorial_split',
            eyebrow: 'Experience It Yourself',
            heading: `Request Your ${resolvedPrimaryCta}`,
            ctaLabel: resolvedPrimaryCta,
            showFormWidget: true,
            showBookingWidget: true,
            areas: areaList,
            spacing: 'balanced',
            tone: 'contrast',
          },
        ],
      };
    }

    if (pageType === 'CUSTOM') {
      return {
        pageType: 'CUSTOM',
        title: cleanTitle,
        slug,
        isHomePage: false,
        sortOrder,
        seo: {
          metaTitle: `${cleanTitle} in ${city} | ${biz}`,
          metaDescription: `Book your ${cleanTitle.toLowerCase()} in ${city} with ${biz}. Fast photo-documented evaluation and transparent written estimate.`,
          ogTitle: `${cleanTitle} | ${biz}`,
          ogDescription: `Schedule your ${cleanTitle.toLowerCase()} with ${biz} in ${city}.`,
          canonicalPath: `/${slug}`,
          noIndex: false,
        },
        sections: [
          {
            id: `sec-${slug}-hero`,
            type: 'hero',
            layout: 'bold_capture',
            eyebrow: `${city} Special Offer`,
            heading: `${cleanTitle} for ${city} Residents`,
            subheading: `Get a thorough documented evaluation and written scope from ${biz} with zero obligation.`,
            ctaLabel: resolvedPrimaryCta,
            ctaHref: '#quote-form',
            media: photos.hero,
            showFormWidget: true,
            spacing: 'balanced',
            tone: 'contrast',
          },
          {
            id: `sec-${slug}-steps`,
            type: 'steps',
            layout: 'numbered_list',
            eyebrow: 'What Is Included',
            heading: 'What Happens During Your Visit',
            items: strategy.processSteps.map((st, idx) => ({
              title: `0${idx + 1}. ${st.title}`,
              description: st.description,
            })),
            spacing: 'balanced',
            tone: 'canvas',
          },
          {
            id: `sec-${slug}-faq`,
            type: 'faq',
            layout: 'centered_minimal',
            eyebrow: 'Questions',
            heading: 'Frequently Asked Questions',
            faqs: strategy.faqs,
            spacing: 'balanced',
            tone: 'surface',
          },
        ],
      };
    }

    return {
      pageType,
      title: cleanTitle,
      slug,
      isHomePage: false,
      sortOrder,
      seo: {
        metaTitle: `${cleanTitle} in ${city} | ${biz}`,
        metaDescription: `${cleanTitle} by ${biz} serving ${city}. Photo-documented inspections, clear written scopes, and responsive local scheduling.`,
        ogTitle: `${cleanTitle} | ${biz}`,
        ogDescription: `Professional ${cleanTitle.toLowerCase()} in ${city} by ${biz}.`,
        canonicalPath: `/${slug}`,
        noIndex: false,
      },
      sections: [
        {
          id: `sec-${slug}-hero`,
          type: 'hero',
          layout: 'editorial_split',
          eyebrow: `${biz} · ${city}`,
          heading: `${cleanTitle} in ${city}`,
          subheading: matchedService.description,
          ctaLabel: resolvedPrimaryCta,
          ctaHref: '#quote-form',
          media: photos.secondary,
          spacing: 'balanced',
          tone: 'contrast',
        },
        {
          id: `sec-${slug}-scope`,
          type: 'services',
          layout: 'grid_cards',
          eyebrow: 'Detailed Scope',
          heading: `How ${biz} Handles ${cleanTitle}`,
            items: resolvedCoreServices.map((s) => ({
              title: s.title,
              description: s.description,
              tag: s.tag,
              imageUrl: s.imageUrl,
              imageAlt: s.imageAlt,
              ctaLabel: resolvedPrimaryCta,
              ctaHref: '#quote-form',
            })),
          spacing: 'balanced',
          tone: 'canvas',
        },
        {
          id: `sec-${slug}-steps`,
          type: 'steps',
          layout: 'numbered_list',
          eyebrow: 'Step-by-Step Process',
          heading: 'Clear Project Execution',
          items: strategy.processSteps.map((st, idx) => ({
            title: `0${idx + 1}. ${st.title}`,
            description: st.description,
          })),
          spacing: 'balanced',
          tone: 'surface',
        },
        {
          id: `sec-${slug}-form`,
          type: 'lead_form',
          layout: 'editorial_split',
          eyebrow: 'Get Started',
          heading: `Schedule ${cleanTitle} Assessment`,
          subheading: `Complete the form below and ${biz} will follow up promptly.`,
          ctaLabel: resolvedPrimaryCta,
          showFormWidget: true,
          showBookingWidget: true,
          areas: areaList,
          spacing: 'balanced',
          tone: 'contrast',
        },
      ],
    };
  };

  let builtPages: GeneratedWebsiteBlueprint['pages'];

  if (params.requestedPages && params.requestedPages.length > 0) {
    const usedSlugs = new Set<string>();
    builtPages = params.requestedPages.map((rawTitle, idx) => {
      const cleanTitle = rawTitle.replace(/\s+landing\s+page$/i, '').trim() || `Page ${idx + 1}`;
      const lower = cleanTitle.toLowerCase();
      let baseSlug = slugifyStudioText(cleanTitle) || `page-${idx + 1}`;
      if (lower === 'home') baseSlug = 'home';
      else if (lower === 'about') baseSlug = 'about';
      else if (lower === 'contact') baseSlug = 'contact';
      let slug = baseSlug;
      if (usedSlugs.has(slug)) {
        slug = `${baseSlug}-${idx + 1}`;
      }
      usedSlugs.add(slug);

      if (lower === 'home') {
        return {
          pageType: 'HOME',
          title: 'Home',
          slug: 'home',
          isHomePage: true,
          sortOrder: idx,
          seo: {
            metaTitle: `${biz} — ${params.industry} in ${city}`,
            metaDescription: strategy.heroSubheadline(biz, city).slice(0, 158),
            ogTitle: `${biz} — ${params.industry} in ${city}`,
            ogDescription: strategy.heroSubheadline(biz, city).slice(0, 158),
            canonicalPath: '/',
            noIndex: false,
          },
          sections: homeSections,
        };
      }
      if (lower === 'about') {
        return {
          pageType: 'ABOUT',
          title: 'About',
          slug: 'about',
          isHomePage: false,
          sortOrder: idx,
          seo: {
            metaTitle: `About ${biz} | Serving ${city}`,
            metaDescription: `Learn how ${biz} serves ${city} property owners with transparent estimates and dedicated local project oversight.`,
            ogTitle: `About ${biz}`,
            ogDescription: `Learn about ${biz} serving ${city}.`,
            canonicalPath: '/about',
            noIndex: false,
          },
          sections: aboutSections,
        };
      }
      if (lower === 'contact') {
        return {
          pageType: 'CONTACT',
          title: 'Contact',
          slug: 'contact',
          isHomePage: false,
          sortOrder: idx,
          seo: {
            metaTitle: `Contact & Book Estimate | ${biz}`,
            metaDescription: `Request a quote or book a consultation with ${biz} in ${city}.`,
            ogTitle: `Contact ${biz}`,
            ogDescription: `Request an estimate from ${biz} in ${city}.`,
            canonicalPath: '/contact',
            noIndex: false,
          },
          sections: contactSections,
        };
      }
      if (lower === 'project gallery' || lower === 'projects' || lower === 'gallery' || lower === 'portfolio') {
        return {
          pageType: 'PROJECTS',
          title: cleanTitle,
          slug,
          isHomePage: false,
          sortOrder: idx,
          seo: {
            metaTitle: `${cleanTitle} | ${biz} in ${city}`,
            metaDescription: `View ${params.industry.toLowerCase()} standards and completed project aesthetics from ${biz} serving ${city}.`,
            ogTitle: `${cleanTitle} | ${biz}`,
            ogDescription: `Craftsmanship and design approach from ${biz}.`,
            canonicalPath: `/${slug}`,
            noIndex: false,
          },
          sections: projectsSections,
        };
      }
      if (lower === 'roofing services' || lower === 'services' || lower === 'treatments') {
        return {
          pageType: 'SERVICES',
          title: cleanTitle,
          slug,
          isHomePage: false,
          sortOrder: idx,
          seo: {
            metaTitle: `${cleanTitle} | ${biz} in ${city}`,
            metaDescription: `Explore ${params.industry.toLowerCase()} services, packages, and transparent quotes from ${biz} in ${city}.`,
            ogTitle: `${cleanTitle} | ${biz}`,
            ogDescription: `Explore ${params.industry.toLowerCase()} services from ${biz} in ${city}.`,
            canonicalPath: `/${slug}`,
            noIndex: false,
          },
          sections: servicesSections,
        };
      }

      return buildCustomServicePage(rawTitle, slug, idx);
    });
  } else {
    builtPages = [
      {
        pageType: 'HOME',
        title: 'Home',
        slug: 'home',
        isHomePage: true,
        sortOrder: 0,
        seo: {
          metaTitle: `${biz} — ${params.industry} in ${city}`,
          metaDescription: strategy.heroSubheadline(biz, city).slice(0, 158),
          ogTitle: `${biz} — ${params.industry} in ${city}`,
          ogDescription: strategy.heroSubheadline(biz, city).slice(0, 158),
          canonicalPath: '/',
          noIndex: false,
        },
        sections: homeSections,
      },
      {
        pageType: 'SERVICES',
        title: 'Services',
        slug: 'services',
        isHomePage: false,
        sortOrder: 1,
        seo: {
          metaTitle: `Services | ${biz} in ${city}`,
          metaDescription: `Explore ${params.industry.toLowerCase()} services, packages, and transparent quotes from ${biz} in ${city}.`,
          ogTitle: `${params.industry} Services | ${biz}`,
          ogDescription: `Explore ${params.industry.toLowerCase()} services from ${biz} in ${city}.`,
          canonicalPath: '/services',
          noIndex: false,
        },
        sections: servicesSections,
      },
      {
        pageType: 'PROJECTS',
        title: 'Projects',
        slug: 'projects',
        isHomePage: false,
        sortOrder: 2,
        seo: {
          metaTitle: `Projects & Portfolio | ${biz}`,
          metaDescription: `View ${params.industry.toLowerCase()} standards and material craftsmanship from ${biz} serving ${city}.`,
          ogTitle: `Projects | ${biz}`,
          ogDescription: `Craftsmanship and design approach from ${biz}.`,
          canonicalPath: '/projects',
          noIndex: false,
        },
        sections: projectsSections,
      },
      {
        pageType: 'ABOUT',
        title: 'About',
        slug: 'about',
        isHomePage: false,
        sortOrder: 3,
        seo: {
          metaTitle: `About ${biz} | Serving ${city}`,
          metaDescription: `Learn how ${biz} serves ${city} property owners with transparent estimates and dedicated local project oversight.`,
          ogTitle: `About ${biz}`,
          ogDescription: `Learn about ${biz} serving ${city}.`,
          canonicalPath: '/about',
          noIndex: false,
        },
        sections: aboutSections,
      },
      {
        pageType: 'CONTACT',
        title: 'Contact',
        slug: 'contact',
        isHomePage: false,
        sortOrder: 4,
        seo: {
          metaTitle: `Contact & Book Estimate | ${biz}`,
          metaDescription: `Request a quote or book a consultation with ${biz} in ${city}.`,
          ogTitle: `Contact ${biz}`,
          ogDescription: `Request an estimate from ${biz} in ${city}.`,
          canonicalPath: '/contact',
          noIndex: false,
        },
        sections: contactSections,
      },
    ];
  }

  const primaryPages = builtPages.filter((p) => !p.isHomePage);
  const ctaSlug =
    builtPages.find((p) => p.pageType === 'CUSTOM' || p.slug.includes('free-'))?.slug ||
    builtPages.find((p) => p.pageType === 'CONTACT')?.slug ||
    'contact';

  const navigation: WebsiteNavItem[] = [
    ...primaryPages.slice(0, 4).map((p) => ({ label: p.title, slug: p.slug })),
    { label: resolvedPrimaryCta, slug: ctaSlug, isCta: true },
  ];

  const footerConfig: WebsiteFooterConfig = {
    tagline: strategy.aboutNarrative,
    address,
    phone,
    email,
    whatsappNumber: params.whatsappNumber || '',
    businessHours: 'Mon–Fri 8:00 AM – 6:00 PM · Sat by Appointment',
    copyrightText: `${biz} (Fictional Demo Business). All rights reserved.`,
    serviceAreas: areaList,
    columns: [
      {
        heading: 'Navigation',
        links: builtPages.slice(0, 6).map((p) => ({ label: p.title, slug: p.slug })),
      },
      {
        heading: 'Key Capabilities',
        links: resolvedCoreServices.slice(0, 5).map((s) => ({
          label: s.title.slice(0, 32),
          slug: builtPages.find((p) => p.pageType === 'SERVICES')?.slug || 'services',
        })),
      },
    ],
  };

  const resolvedCountry =
    /\bkenya\b/i.test(city)
      ? 'KE'
      : /\b(uk|united\s+kingdom|england)\b/i.test(city)
        ? 'GB'
        : /\bcanada\b/i.test(city)
          ? 'CA'
          : /\baustralia\b/i.test(city)
            ? 'AU'
            : 'US';
  const resolvedRegion = city.split(',')[1]?.trim() || (resolvedCountry === 'US' ? 'TX' : '');

  const seoDefaults: WebsiteSeoDefaults = {
    titleSuffix: `${biz} | ${city}`,
    defaultDescription: strategy.heroSubheadline(biz, city).slice(0, 158),
    ogImageUrl: photos.hero.url,
    city: city.split(',')[0]?.trim() || city,
    region: resolvedRegion,
    country: resolvedCountry,
    priceRange: '$$',
    businessHours: 'Mo-Fr 08:00-18:00',
  };

  return {
    name: biz,
    slug: siteSlug,
    industry: params.industry,
    designConcept: params.designConcept,
    designTokens: tokens,
    navigation,
    footerConfig,
    seoDefaults,
    pages: builtPages,
  };
}
