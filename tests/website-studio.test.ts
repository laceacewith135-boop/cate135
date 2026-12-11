import assert from 'node:assert/strict';
import test from 'node:test';
import { planFallbackEmployeeSteps } from '../src/lib/ai-agent.ts';
import { AI_TOOLS_MAP } from '../src/lib/ai-tools.ts';
import {
  inferIndustryFromPrompt,
  validateExternalReplicationUrl,
} from '../src/lib/ai-website-studio.ts';
import {
  buildThreeConceptsForRequest,
  DESIGN_CONCEPT_PRESETS,
  generateMultiPageWebsiteBlueprint,
  INDUSTRY_INTELLIGENCE,
  SUPPORTED_WEBSITE_INDUSTRIES,
} from '../src/lib/design-engine.ts';
import { sanitizeSafeHtmlFragment } from '../src/lib/html-sanitizer.ts';
import { extractWebsiteSpecFromPrompt } from '../src/lib/website-prompt-parser.ts';

test('supports all 15 requested local business industries with unique strategies', () => {
  const expected = [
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

  assert.equal(SUPPORTED_WEBSITE_INDUSTRIES.length, 15);
  for (const ind of expected) {
    assert.ok(
      SUPPORTED_WEBSITE_INDUSTRIES.includes(ind as (typeof SUPPORTED_WEBSITE_INDUSTRIES)[number]),
      `Missing industry: ${ind}`,
    );
    const strategy = INDUSTRY_INTELLIGENCE[ind as keyof typeof INDUSTRY_INTELLIGENCE];
    assert.ok(strategy.coreServices.length >= 3);
    assert.ok(strategy.faqs.length >= 2);
  }
});

test('three design concepts differ in typography, geometry, header/footer style, and hero layouts', () => {
  const concepts = buildThreeConceptsForRequest({
    businessName: 'Lone Star Architectural Roofing',
    city: 'Austin, TX',
    industry: 'Roofing',
  });

  assert.equal(concepts.length, 3);

  const ids = concepts.map((c) => c.conceptId);
  assert.deepEqual(ids, ['luxury_editorial', 'modern_minimal', 'bold_conversion']);

  const displayFonts = new Set(concepts.map((c) => c.designTokens.displayFont));
  const headerStyles = new Set(concepts.map((c) => c.designTokens.headerStyle));
  const footerStyles = new Set(concepts.map((c) => c.designTokens.footerStyle));
  const headlines = new Set(concepts.map((c) => c.heroPreview.headline));

  assert.equal(displayFonts.size, 3, 'Each concept should use a distinct display font');
  assert.equal(headerStyles.size, 3, 'Each concept should use a distinct header style');
  assert.equal(footerStyles.size, 3, 'Each concept should use a distinct footer style');
  assert.equal(headlines.size, 3, 'Each concept should frame a distinct hero headline');

  assert.equal(DESIGN_CONCEPT_PRESETS.luxury_editorial.tokens.radiusScale, 'sharp');
  assert.equal(DESIGN_CONCEPT_PRESETS.modern_minimal.tokens.radiusScale, 'refined');
  assert.equal(DESIGN_CONCEPT_PRESETS.bold_conversion.tokens.headerStyle, 'conversion_sticky');
});

test('generates 5-page agency websites without fabricating credentials or fake 5-star counts', () => {
  const blueprints = [
    generateMultiPageWebsiteBlueprint({
      businessName: 'Lone Star Architectural Roofing',
      city: 'Austin, TX',
      industry: 'Roofing',
      designConcept: 'bold_conversion',
      phone: '(512) 555-0148',
    }),
    generateMultiPageWebsiteBlueprint({
      businessName: 'Alderwood Aesthetic & Family Dental',
      city: 'Scottsdale, AZ',
      industry: 'Dental',
      designConcept: 'modern_minimal',
      phone: '(480) 555-0183',
    }),
    generateMultiPageWebsiteBlueprint({
      businessName: 'Harbor & Oak Design-Build Renovations',
      city: 'Denver, CO',
      industry: 'Home Renovation',
      designConcept: 'luxury_editorial',
      phone: '(303) 555-0192',
    }),
  ];

  for (const bp of blueprints) {
    assert.equal(bp.pages.length, 5);
    assert.deepEqual(
      bp.pages.map((p) => p.pageType),
      ['HOME', 'SERVICES', 'PROJECTS', 'ABOUT', 'CONTACT'],
    );
    assert.equal(bp.pages[0].isHomePage, true);
    assert.ok(bp.seoDefaults.city.length > 0);
    assert.ok(bp.navigation.length >= 4);

    // Ensure no fabricated fake star counts or license numbers leak into generated sections
    const serialized = JSON.stringify(bp);
    assert.equal(serialized.includes('4.9★'), false);
    assert.equal(serialized.includes('180+ verified'), false);

    // Testimonials without real CRM reviews must be clearly marked as editable placeholders
    const homeTestimonials = bp.pages[0].sections.find((s) => s.type === 'testimonials');
    assert.ok(homeTestimonials);
    assert.equal(
      homeTestimonials.testimonials?.every((t) => t.isPlaceholder === true),
      true,
    );
  }
});

test('inferIndustryFromPrompt resolves natural language across trades, clinics, and services', () => {
  assert.equal(
    inferIndustryFromPrompt(
      'Create a premium website for a roofing contractor in Texas specializing in roof replacement and storm damage restoration.',
    ),
    'Roofing',
  );
  assert.equal(
    inferIndustryFromPrompt('Build a website for an aesthetic dental clinic in Scottsdale'),
    'Dental',
  );
  assert.equal(
    inferIndustryFromPrompt('Modern website for a kitchen and bath home renovation contractor'),
    'Home Renovation',
  );
  assert.equal(
    inferIndustryFromPrompt('Editorial website for a personal injury law firm in Chicago'),
    'Law Firm',
  );
  assert.equal(
    inferIndustryFromPrompt('Clean website for an organic facial salon & spa'),
    'Salon & Spa',
  );
});

test('AI Employee registry and planner support multi-page Studio creation, edits, and approval-gated publish', () => {
  assert.equal(AI_TOOLS_MAP.get('create_website')?.requiresApproval, false);
  assert.equal(AI_TOOLS_MAP.get('edit_website_page')?.requiresApproval, false);
  assert.equal(AI_TOOLS_MAP.get('publish_website')?.requiresApproval, true);

  const createPlan = planFallbackEmployeeSteps(
    'Create a premium website for Lone Star Roofing in Austin, TX',
  );
  assert.equal(createPlan.calls[0]?.toolName, 'create_website');

  const createAndPublish = planFallbackEmployeeSteps(
    'Create and publish a modern website for a dental clinic in Scottsdale, AZ',
  );
  assert.deepEqual(
    createAndPublish.calls.map((c) => c.toolName),
    ['create_website', 'publish_website'],
  );

  const editPlan = planFallbackEmployeeSteps('Edit my website homepage to look more luxurious');
  assert.equal(editPlan.calls[0]?.toolName, 'edit_website_page');
});

test('planFallbackEmployeeSteps extracts full 11-page Apex Roofing & Restoration DFW specification without misrouting', () => {
  const fullBrief = `Build a complete, premium, fully functional demo website for a fictional US roofing company called **Apex Roofing & Restoration**, targeting Dallas–Fort Worth, Texas.

### 1. Design and branding
- Premium navy blue, white and orange branding.

### 2. Pages
Create:
- Home
- About
- Roofing Services
- Roof Replacement
- Roof Repair
- Storm Damage Restoration
- Roof Inspection
- Project Gallery
- Reviews
- Contact
- Free Roof Inspection landing page

### 3. Homepage
Suggested headline: "Protect Your Home. Trust Your Roof to the Experts."

### 4. WhatsApp integration
Use this number: **+254722576464**

### 8. Preview and publishing
I must be able to:
- Preview every page before publishing.

Finally, report pages created, features working, integrations connected, outstanding configuration, build results and the preview URL.`;

  const plan = planFallbackEmployeeSteps(fullBrief);
  assert.equal(plan.needsClarification, false);
  assert.deepEqual(
    plan.calls.map((c) => c.toolName),
    ['create_website'],
  );

  const args = plan.calls[0].arguments as Record<string, unknown>;
  assert.equal(args['businessName'], 'Apex Roofing & Restoration');
  assert.equal(args['industry'], 'Roofing');
  assert.match(String(args['city']), /Dallas/i);
  assert.equal(args['whatsappNumber'], '+254722576464');
  assert.equal(args['headline'], 'Protect Your Home. Trust Your Roof to the Experts.');
  assert.equal((args['requestedPages'] as string[])?.length, 11);
  assert.equal((args['customColors'] as Record<string, string>)?.['accentColor'], '#EA580C');

  const bp = generateMultiPageWebsiteBlueprint({
    businessName: String(args['businessName']),
    city: String(args['city']),
    industry: 'Roofing',
    designConcept: 'bold_conversion',
    phone: String(args['phone']),
    whatsappNumber: String(args['whatsappNumber']),
    offer: String(args['headline']),
    serviceAreas: args['serviceAreas'] as string[],
    customColors: args['customColors'] as Record<string, string>,
    requestedPages: args['requestedPages'] as string[],
  });

  assert.equal(bp.pages.length, 11);
  assert.equal(bp.footerConfig.whatsappNumber, '+254722576464');
  assert.equal(bp.designTokens.accentColor, '#EA580C');
  assert.equal(bp.pages[0].sections[0].heading, 'Protect Your Home. Trust Your Roof to the Experts.');
  const serialized = JSON.stringify(bp);
  assert.equal(serialized.includes('4.9★'), false);
});

test('extractWebsiteSpecFromPrompt generalizes cleanly to Dental, Plumbing, custom colors, inline page lists, email, and CTA', () => {
  const dentalPrompt = `Create a clean, modern dental clinic website for Harbor Dental Studio in Miami, Florida with emerald and teal branding.
Pages: Home, About, Treatments, Doctors, Pricing, Contact
Phone: (305) 555-0199
Email: hello@harbordental.example
Headline: "Gentle Modern Dentistry in Miami"
Primary CTA: "Book Smile Consult"
Service Areas: Miami, Coral Gables, Coconut Grove, Brickell`;

  const dentalPlan = planFallbackEmployeeSteps(dentalPrompt);
  assert.deepEqual(
    dentalPlan.calls.map((c) => c.toolName),
    ['create_website'],
  );

  const dentalArgs = dentalPlan.calls[0].arguments as Record<string, unknown>;
  assert.equal(dentalArgs['businessName'], 'Harbor Dental Studio');
  assert.equal(dentalArgs['industry'], 'Dental');
  assert.equal(dentalArgs['city'], 'Miami, FL');
  assert.equal(dentalArgs['phone'], '(305) 555-0199');
  assert.equal(dentalArgs['email'], 'hello@harbordental.example');
  assert.equal(dentalArgs['headline'], 'Gentle Modern Dentistry in Miami');
  assert.equal(dentalArgs['ctaLabel'], 'Book Smile Consult');
  assert.deepEqual(dentalArgs['serviceAreas'], ['Miami', 'Coral Gables', 'Coconut Grove', 'Brickell']);
  assert.deepEqual(dentalArgs['requestedPages'], ['Home', 'About', 'Treatments', 'Doctors', 'Pricing', 'Contact']);
  assert.equal((dentalArgs['customColors'] as Record<string, string>)['accentColor'], '#0D9488');

  const dentalBp = generateMultiPageWebsiteBlueprint({
    businessName: String(dentalArgs['businessName']),
    city: String(dentalArgs['city']),
    industry: 'Dental',
    designConcept: 'modern_minimal',
    phone: String(dentalArgs['phone']),
    email: String(dentalArgs['email']),
    offer: String(dentalArgs['headline']),
    ctaLabel: String(dentalArgs['ctaLabel']),
    serviceAreas: dentalArgs['serviceAreas'] as string[],
    customColors: dentalArgs['customColors'] as Record<string, string>,
    requestedPages: dentalArgs['requestedPages'] as string[],
  });

  assert.equal(dentalBp.pages.length, 6);
  assert.equal(dentalBp.pages[0].sections[0].ctaLabel, 'Book Smile Consult');
  const pricingPage = dentalBp.pages.find((p) => p.title === 'Pricing');
  assert.ok(pricingPage);
  assert.equal(pricingPage.sections.some((s) => s.type === 'pricing'), true);
  const doctorsPage = dentalBp.pages.find((p) => p.title === 'Doctors');
  assert.ok(doctorsPage);
  assert.equal(doctorsPage.pageType, 'ABOUT');

  const hexPlumbingSpec = extractWebsiteSpecFromPrompt(
    'Build a website for Summit Plumbing & Drain in Denver, Colorado with colors #1E293B and #F97316. Pages: Home, Emergency Repairs, FAQ, Contact',
  );
  assert.equal(hexPlumbingSpec.businessName, 'Summit Plumbing & Drain');
  assert.equal(hexPlumbingSpec.industry, 'Plumbing');
  assert.equal(hexPlumbingSpec.city, 'Denver, CO');
  assert.equal(hexPlumbingSpec.customColors?.primaryColor, '#1E293B');
  assert.equal(hexPlumbingSpec.customColors?.accentColor, '#F97316');
  assert.deepEqual(hexPlumbingSpec.requestedPages, ['Home', 'Emergency Repairs', 'FAQ', 'Contact']);
});

test('Coastline Cleaning Services prompt extracts Mombasa, 5 services, cleaning-only imagery, Google Maps, and preferred date quote form', async () => {
  const cleaningPrompt = `Build a professional, modern website for a fictional Mombasa-based cleaning company called **Coastline Cleaning Services**.

BUSINESS DETAILS:
- Phone/WhatsApp: +254722576464
- Location: Mombasa, Kenya
- Services: Residential Cleaning, Office Cleaning, Deep Cleaning, Sofa Cleaning and Move-in/Move-out Cleaning.

REQUIREMENTS:
1. WEBSITE DESIGN
- Premium, modern, professional design.
- Responsive on mobile, tablet and desktop.
- Strong homepage with an attention-grabbing headline.
- Professional service sections with images.
- Customer testimonials.
- About section.
- Contact section.
- Clear navigation and footer.

2. FUNCTIONAL FEATURES
- Every CTA button must work.
- Add WhatsApp buttons that open WhatsApp with a prefilled message.
- Add a functional booking/request-a-quote form.
- Add clickable phone number.
- Add service-specific inquiry buttons.
- Add Google Maps location section.
- Add a working mobile navigation menu.

3. LEAD GENERATION
- Make it easy for visitors to request a quote.
- Collect customer name, phone number, service required and preferred date.`;

  const spec = extractWebsiteSpecFromPrompt(cleaningPrompt);
  assert.equal(spec.businessName, 'Coastline Cleaning Services');
  assert.equal(spec.industry, 'Cleaning');
  assert.equal(spec.city, 'Mombasa, Kenya');
  assert.equal(spec.whatsappNumber, '+254722576464');
  assert.equal(spec.phone, '+254722576464');
  assert.equal(spec.includeGoogleMap, true);
  assert.equal(spec.includePreferredDate, true);
  assert.equal(spec.requireEmail, false);
  assert.deepEqual(spec.requestedServices, [
    'Residential Cleaning',
    'Office Cleaning',
    'Deep Cleaning',
    'Sofa Cleaning',
    'Move-in/Move-out Cleaning',
  ]);

  const plan = planFallbackEmployeeSteps(cleaningPrompt);
  assert.equal(plan.needsClarification, false);
  assert.deepEqual(
    plan.calls.map((c) => c.toolName),
    ['create_website'],
  );

  const args = plan.calls[0].arguments as Record<string, unknown>;
  assert.equal(args['industry'], 'Cleaning');
  assert.equal(args['city'], 'Mombasa, Kenya');
  assert.equal(args['includeGoogleMap'], true);
  assert.equal(args['includePreferredDate'], true);
  assert.equal(args['requireEmail'], false);

  const bp = generateMultiPageWebsiteBlueprint({
    businessName: String(args['businessName']),
    city: String(args['city']),
    industry: 'Cleaning',
    designConcept: 'modern_minimal',
    phone: String(args['phone']),
    whatsappNumber: String(args['whatsappNumber']),
    requestedServices: args['requestedServices'] as string[],
    includeGoogleMap: true,
    serviceAreas: args['serviceAreas'] as string[],
  });

  // Zero roofing imagery anywhere in the generated Cleaning site
  const serialized = JSON.stringify(bp);
  assert.equal(/roofing/i.test(serialized), false, 'Cleaning website must not contain roofing assets or copy');
  assert.equal(/cleaning_/i.test(serialized), true, 'Cleaning website should use generated cleaning photography');

  // Verify SEO defaults resolve Kenya
  assert.equal(bp.seoDefaults.country, 'KE');

  // Verify Home page contains all 5 requested services with per-card images and location_map
  const homePage = bp.pages[0];
  const homeServicesSection = homePage.sections.find((s) => s.id === 'sec-services');
  assert.ok(homeServicesSection?.items);
  assert.deepEqual(
    homeServicesSection.items.map((item) => item.title),
    [
      'Residential Cleaning',
      'Office Cleaning',
      'Deep Cleaning',
      'Sofa Cleaning',
      'Move-in/Move-out Cleaning',
    ],
  );
  assert.equal(
    homeServicesSection.items.every((item) => Boolean(item.imageUrl) && !/roofing/i.test(item.imageUrl || '')),
    true,
  );
  assert.equal(
    homePage.sections.some((s) => s.type === 'location_map' && s.mapQuery === 'Mombasa, Kenya'),
    true,
  );
  assert.equal(
    homePage.sections.some((s) => s.type === 'about'),
    true,
  );

  // Verify Contact page includes Google Maps section
  const contactPage = bp.pages.find((p) => p.pageType === 'CONTACT');
  assert.ok(contactPage);
  assert.equal(
    contactPage.sections.some((s) => s.type === 'location_map' && s.mapQuery === 'Mombasa, Kenya'),
    true,
  );
});

test('Mombasa Prime Properties real estate prompt extracts Real Estate industry, Mombasa, Kenya, WhatsApp, and luxury black & gold design', () => {
  const realEstatePrompt = `Build a premium, fully functional real estate agency website for a fictional company called Mombasa Prime Properties, based in Mombasa, Kenya.

BUSINESS CONTACT:
WhatsApp: +254722576464

DESIGN:
- Luxury real estate aesthetic.
- Elegant typography, professional property photography and modern layouts.
- Premium color palette: black, white and gold.
- Fully responsive across mobile, tablet and desktop.

WEBSITE PAGES:
1. HOMEPAGE
- Headline: Find Your Perfect Property in Mombasa.
- Property search section.

2. PROPERTY LISTINGS
Create at least 6 realistic DEMO properties with pricing in KES.`;

  const spec = extractWebsiteSpecFromPrompt(realEstatePrompt);
  assert.equal(spec.businessName, 'Mombasa Prime Properties');
  assert.equal(spec.industry, 'Real Estate');
  assert.equal(spec.city, 'Mombasa, Kenya');
  assert.equal(spec.whatsappNumber, '+254722576464');
  assert.equal(spec.customColors?.primaryColor, '#18181B');
  assert.equal(spec.customColors?.accentColor, '#D97706');

  const plan = planFallbackEmployeeSteps(realEstatePrompt);
  assert.equal(plan.needsClarification, false);
  assert.equal(plan.calls[0].toolName, 'create_website');

  const args = plan.calls[0].arguments as Record<string, unknown>;
  assert.equal(args['industry'], 'Real Estate');
  assert.equal(args['city'], 'Mombasa, Kenya');

  const bp = generateMultiPageWebsiteBlueprint({
    businessName: String(args['businessName']),
    city: String(args['city']),
    industry: 'Real Estate',
    designConcept: 'luxury_editorial',
    whatsappNumber: String(args['whatsappNumber']),
    customColors: args['customColors'] as Record<string, string>,
  });

  assert.equal(bp.seoDefaults.country, 'KE');
  assert.equal(bp.designTokens.primaryColor, '#18181B');
  assert.equal(bp.designTokens.accentColor, '#D97706');
});

test('sanitizeSafeHtmlFragment removes XSS scripts and handlers while keeping clean Tailwind markup', () => {
  const dirty = `<div class="grid gap-4" onclick="alert(1)"><script>fetch('evil')</script><iframe src="https://evil.test"></iframe><img src="x" onerror="steal()" /><a href="javascript:alert(2)">Bad</a><p class="text-sm">Luxury Coastal Living</p></div>`;
  const clean = sanitizeSafeHtmlFragment(dirty);

  assert.equal(/<script/i.test(clean), false);
  assert.equal(/<iframe/i.test(clean), false);
  assert.equal(/onerror/i.test(clean), false);
  assert.equal(/onclick/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.equal(clean.includes('Luxury Coastal Living'), true);
});

test('validateExternalReplicationUrl blocks SSRF internal hosts and metadata endpoints', async () => {
  const localhostRes = await validateExternalReplicationUrl('http://localhost:3000/secret');
  assert.equal(localhostRes.ok, false);

  const loopbackRes = await validateExternalReplicationUrl('http://127.0.0.1:8080');
  assert.equal(loopbackRes.ok, false);

  const metadataRes = await validateExternalReplicationUrl('http://169.254.169.254/latest/meta-data');
  assert.equal(metadataRes.ok, false);

  const privateIpRes = await validateExternalReplicationUrl('https://10.0.0.1/internal');
  assert.equal(privateIpRes.ok, false);

  const badProto = await validateExternalReplicationUrl('ftp://example.com');
  assert.equal(badProto.ok, false);
});

test('extractWebsiteSpecFromPrompt captures reference URLs for design replication', () => {
  const spec = extractWebsiteSpecFromPrompt(
    'Replicate the design of https://luxury-architecture.example for Mombasa Prime Properties in Mombasa, Kenya',
  );
  assert.equal(spec.replicateUrl, 'https://luxury-architecture.example');
  assert.equal(spec.industry, 'Real Estate');
});




