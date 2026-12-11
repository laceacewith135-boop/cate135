import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bath,
  BedDouble,
  Bot,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  GripVertical,
  Heart,
  Image as ImageIcon,
  Layers,
  Mail,
  MapPin,
  Maximize2,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, memo, useEffect, useState } from 'react';
import type {
  DesignTokens,
  StudioPropertyItem,
  StudioSection,
  WebsiteChatbotConfig,
  WebsiteFooterConfig,
  WebsiteNavItem,
  WebsitePageRecord,
  WebsiteRecord,
} from '../../types/website-studio';
import { apiRequest } from '../../lib/api';
import { buildDemoPropertiesForCity } from '../../lib/design-engine';
import { sanitizeSafeHtmlFragment } from '../../lib/html-sanitizer';

export interface PublicFormDefinition {
  id: number;
  name: string;
  submitLabel: string;
  thankYouMessage: string;
  fields: Array<{
    name: string;
    label: string;
    type: 'text' | 'email' | 'phone' | 'textarea' | 'select' | 'date';
    required: boolean;
    options?: string[];
  }>;
}

export interface OpenCalendarSlot {
  startsAt: string;
  endsAt: string;
  label: string;
}

interface SiteRendererProps {
  website: Pick<
    WebsiteRecord,
    'name' | 'slug' | 'industry' | 'designTokens' | 'navigation' | 'footerConfig'
  > & {
    id?: number;
    chatbotConfig?: WebsiteChatbotConfig;
  };
  pages: Array<Pick<WebsitePageRecord, 'id' | 'title' | 'slug' | 'isHomePage' | 'pageType'>>;
  activePage: Pick<WebsitePageRecord, 'id' | 'title' | 'slug' | 'sections' | 'formId'>;
  attachedForm?: PublicFormDefinition | null;
  openSlots?: OpenCalendarSlot[];
  orgSlug?: string;
  deviceViewport?: 'desktop' | 'tablet' | 'mobile';
  editable?: boolean;
  selectedSectionId?: string | null;
  onSelectPage?: (slug: string) => void;
  onSelectSection?: (sectionId: string) => void;
  onUpdateSectionInline?: (sectionId: string, patch: Partial<StudioSection>) => void;
  onReorderSections?: (fromIndex: number, toIndex: number) => void;
  onDuplicateSection?: (sectionId: string) => void;
  onDeleteSection?: (sectionId: string) => void;
  onRequestMediaPick?: (sectionId: string, galleryIndex?: number) => void;
}

const FALLBACK_IMAGE = '/src/assets/images/home_services_exterior_1796890022002.jpg';

function resolveRadiusClass(scale: DesignTokens['radiusScale']): string {
  if (scale === 'sharp') return 'rounded-none';
  if (scale === 'soft') return 'rounded-2xl';
  return 'rounded-lg';
}

function resolvePaddingClass(
  sectionSpacing: StudioSection['spacing'],
  globalScale: DesignTokens['spacingScale'],
): string {
  const mode = sectionSpacing || globalScale || 'balanced';
  if (mode === 'compact') return 'py-10 px-6 md:px-10';
  if (mode === 'airy') return 'py-20 md:py-24 px-6 md:px-12';
  return 'py-14 md:py-16 px-6 md:px-10';
}

function buildButtonStyle(tokens: DesignTokens, variant: 'primary' | 'secondary' | 'contrast') {
  const radius =
    tokens.buttonStyle === 'pill_clean'
      ? '9999px'
      : tokens.radiusScale === 'sharp'
        ? '0px'
        : tokens.radiusScale === 'soft'
          ? '12px'
          : '8px';

  if (variant === 'secondary') {
    return {
      borderRadius: radius,
      border: `1px solid ${tokens.borderColor}`,
      color: tokens.textColor,
      backgroundColor: 'transparent',
    };
  }
  if (variant === 'contrast') {
    return {
      borderRadius: radius,
      backgroundColor: tokens.accentColor,
      color: '#FFFFFF',
    };
  }
  if (tokens.buttonStyle === 'editorial_underline') {
    return {
      borderRadius: '0px',
      backgroundColor: tokens.primaryColor,
      color: '#FFFFFF',
    };
  }
  return {
    borderRadius: radius,
    backgroundColor: tokens.primaryColor,
    color: '#FFFFFF',
  };
}

export const SiteRenderer = memo(function SiteRenderer({
  website,
  pages,
  activePage,
  attachedForm,
  openSlots = [],
  orgSlug,
  deviceViewport = 'desktop',
  editable = false,
  selectedSectionId = null,
  onSelectPage,
  onSelectSection,
  onUpdateSectionInline,
  onReorderSections,
  onDuplicateSection,
  onDeleteSection,
  onRequestMediaPick,
}: SiteRendererProps) {
  const tokens = website.designTokens;
  const footer: WebsiteFooterConfig = website.footerConfig;
  const radiusCls = resolveRadiusClass(tokens.radiusScale);
  const isCompactViewport = deviceViewport === 'mobile';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [allPagesMenuOpen, setAllPagesMenuOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    photos: Array<{ url: string; alt: string; caption?: string }>;
    index: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => setShowBackToTop(window.scrollY > 240);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Interactive Conversion Form state
  const [formAnswers, setFormAnswers] = useState<Record<string, string>>({});
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formSubmittedMessage, setFormSubmittedMessage] = useState('');
  const [formError, setFormError] = useState('');

  // Interactive Appointment Booking state
  const [bookingTab, setBookingTab] = useState<'quote' | 'appointment'>('quote');
  const [selectedSlot, setSelectedSlot] = useState<string>(openSlots[0]?.startsAt || '');
  const [bookName, setBookName] = useState('');
  const [bookEmail, setBookEmail] = useState('');
  const [bookPhone, setBookPhone] = useState('');
  const [bookNotes, setBookNotes] = useState('');
  const [bookSubmitting, setBookSubmitting] = useState(false);
  const [bookConfirmation, setBookConfirmation] = useState('');
  const [bookError, setBookError] = useState('');

  // Interactive Property Listings & Detail Modal state
  const [propSearchTerm, setPropSearchTerm] = useState('');
  const [propTypeFilter, setPropTypeFilter] = useState('All');
  const [propStatusFilter, setPropStatusFilter] = useState('All');
  const [propBedroomsFilter, setPropBedroomsFilter] = useState('All');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savedPropertyIds, setSavedPropertyIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(`lg_saved_props_${website.slug}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [selectedPropertyModal, setSelectedPropertyModal] = useState<StudioPropertyItem | null>(null);
  const [propModalGalleryIdx, setPropertyModalGalleryIdx] = useState(0);
  const [propModalInquirySent, setPropModalInquirySent] = useState(false);
  const [propModalSubmitting, setPropModalSubmitting] = useState(false);
  const [propModalError, setPropModalError] = useState('');
  const [propModalForm, setPropModalForm] = useState({
    name: '',
    phone: '',
    email: '',
    preferredDate: '',
    inquiryType: 'Schedule Private Viewing',
    notes: '',
  });

  // Floating Gemini AI Website Chatbot state
  const chatbotEnabled = website.chatbotConfig?.enabled ?? true;
  const chatbotAccent = website.chatbotConfig?.accentColor || tokens.accentColor || tokens.primaryColor;
  const chatbotName = website.chatbotConfig?.botName || `${website.name} Gemini Concierge`;
  const chatbotQuickQuestions =
    website.chatbotConfig?.quickQuestions && website.chatbotConfig.quickQuestions.length > 0
      ? website.chatbotConfig.quickQuestions
      : [
          `What ${website.industry.toLowerCase()} options do you offer?`,
          'How do I request a quote or appointment?',
        ];
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>(() => [
    {
      role: 'assistant',
      text:
        website.chatbotConfig?.greeting ||
        `Hi! Welcome to ${website.name}. Ask me anything about our ${website.industry.toLowerCase()} services, pricing, or availability.`,
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatLeadFormOpen, setChatLeadFormOpen] = useState(false);
  const [chatVisitorName, setChatVisitorName] = useState('');
  const [chatVisitorPhone, setChatVisitorPhone] = useState('');
  const [chatVisitorEmail, setChatVisitorEmail] = useState('');
  const [chatLeadSaved, setChatLeadSaved] = useState(false);

  async function handleSendWebsiteChat(rawMsg: string) {
    const clean = rawMsg.trim();
    if (!clean || chatSending) return;
    const historySnapshot = chatMessages.slice(-8);
    setChatMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setChatInput('');
    setChatSending(true);
    try {
      const payload = {
        message: clean,
        history: historySnapshot,
        ...(chatVisitorName.trim() ? { visitorName: chatVisitorName.trim() } : {}),
        ...(chatVisitorPhone.trim() ? { visitorPhone: chatVisitorPhone.trim() } : {}),
        ...(chatVisitorEmail.trim() ? { visitorEmail: chatVisitorEmail.trim() } : {}),
      };

      let data: { reply?: string; leadCaptured?: boolean; error?: string };
      if (orgSlug) {
        const res = await fetch(
          `/api/sites/public/websites/${encodeURIComponent(orgSlug)}/${encodeURIComponent(website.slug)}/chat`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
        );
        data = (await res.json()) as { reply?: string; leadCaptured?: boolean; error?: string };
        if (!res.ok) throw new Error(data.error || 'Could not reach assistant.');
      } else if (website.id) {
        data = await apiRequest<{ reply?: string; leadCaptured?: boolean }>(
          `/api/sites/websites/${website.id}/chat-preview`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        );
      } else {
        throw new Error('Save or publish website first to test live chat.');
      }

      if (data.leadCaptured) {
        setChatLeadSaved(true);
        setChatLeadFormOpen(false);
      }
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            data.reply ||
            `Thanks for reaching out to ${website.name}! Share your phone or email for a quick follow-up.`,
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to send message right now.',
        },
      ]);
    } finally {
      setChatSending(false);
    }
  }

  const toggleSaveProperty = (propId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSavedPropertyIds((prev) => {
      const next = prev.includes(propId) ? prev.filter((id) => id !== propId) : [...prev, propId];
      try {
        localStorage.setItem(`lg_saved_props_${website.slug}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const navItems: WebsiteNavItem[] =
    website.navigation && website.navigation.length > 0
      ? website.navigation
      : pages.map((p) => ({ label: p.title, slug: p.slug }));

  const navLinks = navItems.filter((n) => !n.isCta).slice(0, 5);
  const navCta = navItems.find((n) => n.isCta) || {
    label: 'Request Estimate',
    slug: 'contact',
    isCta: true,
  };

  function handleNavigatePage(slug: string, prefillService?: string) {
    setMobileMenuOpen(false);
    setAllPagesMenuOpen(false);
    if (prefillService) {
      setFormAnswers((prev) => ({ ...prev, service_required: prefillService }));
    }
    if (slug === activePage.slug) {
      const q = document.getElementById('quote-form');
      if (q) q.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (onSelectPage) {
      onSelectPage(slug);
      return;
    }
    const el = document.getElementById('quote-form');
    if (slug === 'contact' && el && !orgSlug) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  function handleScrollTop() {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    document.getElementById('site-top-anchor')?.scrollIntoView({ behavior: 'smooth' });
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');

    const emailField = attachedForm?.fields?.find((f) => f.name === 'email');
    const isEmailRequired = emailField ? emailField.required : false;
    const fullNameVal = (formAnswers['full_name'] || '').trim();
    const emailVal = (formAnswers['email'] || '').trim();
    const phoneVal = (formAnswers['phone'] || '').trim();
    if (fullNameVal.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (phoneVal.replace(/[^\d]/g, '').length < 7) {
      setFormError('Please enter a valid phone number.');
      return;
    }
    if ((isEmailRequired || emailVal.length > 0) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (!attachedForm?.id) {
      setFormError('No CRM lead form is attached to this page yet. Attach a Lead Form in Page Settings before collecting live leads.');
      return;
    }
    setFormSubmitting(true);
    try {
      const res = await fetch(`/api/sites/public/forms/${attachedForm.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: formAnswers,
          sourceSlug: `${website.slug}/${activePage.slug}`,
        }),
      });
      const json = (await res.json()) as { error?: string; thankYouMessage?: string };
      if (!res.ok) throw new Error(json.error || 'Submission failed.');
      setFormSubmittedMessage(
        json.thankYouMessage || 'Thank you! Your request has been sent to our desk.',
      );
      setFormAnswers({});
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send form.');
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleBookingSubmit(e: FormEvent) {
    e.preventDefault();
    setBookError('');
    if (!orgSlug) {
      setBookConfirmation(
        'Preview booking verified — publish the site to activate live CRM & Calendar booking.',
      );
      return;
    }
    const slotToUse = selectedSlot || openSlots[0]?.startsAt || new Date(Date.now() + 86_400_000).toISOString();
    setBookSubmitting(true);
    try {
      const res = await fetch(`/api/sites/public/websites/${orgSlug}/${website.slug}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: bookName,
          email: bookEmail,
          phone: bookPhone,
          startsAt: slotToUse,
          appointmentType: `${website.industry} Consultation`,
          notes: bookNotes,
          pageSlug: activePage.slug,
        }),
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(json.error || 'Booking failed.');
      setBookConfirmation(json.message || 'Appointment reserved!');
      setBookName('');
      setBookEmail('');
      setBookPhone('');
      setBookNotes('');
    } catch (err) {
      setBookError(err instanceof Error ? err.message : 'Could not book slot.');
    } finally {
      setBookSubmitting(false);
    }
  }

  const cleanPhoneHref = footer.phone
    ? `tel:${footer.phone.replace(/[^+\d]/g, '')}`
    : undefined;
  const cleanWhatsappDigits = footer.whatsappNumber
    ? footer.whatsappNumber.replace(/[^\d]/g, '')
    : '';

  function buildWhatsAppHref(
    contextOverride?: 'general' | 'repairs' | 'storm' | 'contact',
    serviceTitle?: string,
  ): string | undefined {
    if (!cleanWhatsappDigits) return undefined;
    if (serviceTitle) {
      const msg = `Hello ${website.name}, I'm interested in ${serviceTitle}. Can I get a quote?`;
      return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(msg)}`;
    }
    const isRoofing = website.industry.toLowerCase().includes('roof');
    const isRealEstate =
      website.industry.toLowerCase().includes('real estate') ||
      website.industry.toLowerCase().includes('property');
    const slugLower = activePage.slug.toLowerCase();
    const ctx =
      contextOverride ||
      (slugLower.includes('repair')
        ? 'repairs'
        : slugLower.includes('storm')
          ? 'storm'
          : slugLower.includes('contact') || slugLower.includes('about')
            ? 'contact'
            : 'general');

    const text = isRealEstate
      ? ctx === 'contact'
        ? `Hello ${website.name}, I'd like to speak with a property specialist.`
        : `Hello ${website.name}, I am inquiring about available luxury properties in Mombasa.`
      : isRoofing
        ? ctx === 'repairs'
          ? 'Hello, I need help with a roof repair.'
          : ctx === 'storm'
            ? "Hello, my roof has storm damage. I'd like an inspection."
            : ctx === 'contact'
              ? "Hello, I'd like to speak with your team."
              : "Hello, I'm interested in your roofing services. Can I get a free roof inspection?"
        : ctx === 'contact'
          ? "Hello, I'd like to speak with your team."
          : `Hello, I'm interested in your ${website.industry.toLowerCase()} services. Can I get a quote?`;

    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(text)}`;
  }

  function buildPropertyWhatsAppHref(prop: StudioPropertyItem) {
    if (!cleanWhatsappDigits) return undefined;
    const msg = `Hello ${website.name}, I am inquiring about ${prop.name} (${prop.location}, ${prop.priceFormatted}). Please share property specifications and private viewing availability.`;
    return `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(msg)}`;
  }

  const whatsappHref = buildWhatsAppHref();

  function renderBrandMark(size = 28) {
    const indLower = website.industry.toLowerCase();
    const isRealEstate =
      indLower.includes('real estate') ||
      indLower.includes('property') ||
      indLower.includes('properties');
    const isCleaning = indLower.includes('clean');
    const isMedical = indLower.includes('dent') || indLower.includes('medical');
    const isBuilding =
      indLower.includes('roof') ||
      indLower.includes('construct') ||
      indLower.includes('renovation');

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="8" fill={tokens.primaryColor} />
        {isRealEstate ? (
          <>
            <path
              d="M18 5L30 14.5V30H22V20H14V30H6V14.5L18 5Z"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M18 11L25 16.5V26H21V19H15V26H11V16.5L18 11Z"
              fill={tokens.accentColor}
            />
            <circle cx="18" cy="15" r="1.8" fill="#FFFFFF" />
          </>
        ) : isCleaning ? (
          <>
            <path
              d="M18 7.5L20.3 13.7L26.5 16L20.3 18.3L18 24.5L15.7 18.3L9.5 16L15.7 13.7L18 7.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M7.5 26.5C10.5 24.2 14 24.2 18 26.5C22 28.8 25.5 28.8 28.5 26.5"
              stroke={tokens.accentColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="26.5" cy="10" r="1.8" fill={tokens.accentColor} />
          </>
        ) : isMedical ? (
          <>
            <path
              d="M18 9V27M9 18H27"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="25.5" cy="10.5" r="2.5" fill={tokens.accentColor} />
          </>
        ) : isBuilding ? (
          <>
            <path
              d="M6 19.5L18 9L30 19.5"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M11 19V27H25V19"
              stroke={tokens.accentColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 27V21.5H20.5V27"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <path
              d="M18 7L28 13V23L18 29L8 23V13L18 7Z"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="18" r="3.5" fill={tokens.accentColor} />
          </>
        )}
      </svg>
    );
  }

  function renderLeadOrBookingCard(darkSurface: boolean) {
    const cardBg = darkSurface ? 'rgba(255,255,255,0.06)' : tokens.surfaceColor;
    const cardBorder = darkSurface ? 'rgba(255,255,255,0.16)' : tokens.borderColor;
    const headingClr = darkSurface ? tokens.contrastTextColor : tokens.textColor;
    const subClr = darkSurface ? 'rgba(255,255,255,0.72)' : tokens.mutedTextColor;
    const inputStyle = {
      backgroundColor: darkSurface ? 'rgba(255,255,255,0.09)' : '#FFFFFF',
      borderColor: darkSurface ? 'rgba(255,255,255,0.2)' : tokens.borderColor,
      color: darkSurface ? '#FFFFFF' : tokens.textColor,
    };

    const defaultServiceOptions = website.industry.toLowerCase().includes('clean')
      ? [
          'Residential Cleaning',
          'Office Cleaning',
          'Deep Cleaning',
          'Sofa Cleaning',
          'Move-in/Move-out Cleaning',
        ]
      : website.industry.toLowerCase().includes('real estate') || website.industry.toLowerCase().includes('property')
        ? [
            'Property Viewing Request',
            'Buyer Inquiry & Search Brief',
            'Seller Consultation & Market Valuation',
            'Luxury Long-Term Rental',
            'Commercial & Coastal Investment',
            'General Real Estate Inquiry',
          ]
      : website.industry.toLowerCase().includes('roof')
        ? ['Roof Replacement', 'Roof Repair', 'Storm Damage Restoration', 'Free Roof Inspection', 'Other']
        : [`${website.industry} Consultation`, `${website.industry} Service`, 'Other'];

    const formFields = attachedForm?.fields?.length
      ? attachedForm.fields
      : [
          { name: 'full_name', label: 'Full Name', type: 'text' as const, required: true },
          { name: 'phone', label: 'Phone Number', type: 'phone' as const, required: true },
          {
            name: 'service_required',
            label: 'Service Required',
            type: 'select' as const,
            required: true,
            options: defaultServiceOptions,
          },
          { name: 'preferred_date', label: 'Preferred Date', type: 'date' as const, required: false },
          {
            name: 'problem_description',
            label: 'Notes / Details',
            type: 'textarea' as const,
            required: false,
          },
        ];

    const isRealEstateBiz =
      website.industry.toLowerCase().includes('real estate') ||
      website.industry.toLowerCase().includes('property');

    return (
      <div
        className={`p-6 md:p-7 border ${radiusCls}`}
        style={{ backgroundColor: cardBg, borderColor: cardBorder }}
      >
        <div
          className="flex items-center gap-1 p-1 mb-5 border text-xs font-medium"
          style={{
            borderColor: cardBorder,
            borderRadius: tokens.radiusScale === 'sharp' ? '0px' : '8px',
          }}
        >
          <button
            type="button"
            onClick={() => setBookingTab('quote')}
            className="flex-1 py-2 px-3 text-center whitespace-nowrap transition-colors"
            style={{
              backgroundColor:
                bookingTab === 'quote'
                  ? darkSurface
                    ? '#FFFFFF'
                    : tokens.primaryColor
                  : 'transparent',
              color:
                bookingTab === 'quote'
                  ? darkSurface
                    ? '#0F172A'
                    : '#FFFFFF'
                  : subClr,
              borderRadius: tokens.radiusScale === 'sharp' ? '0px' : '6px',
            }}
          >
            {isRealEstateBiz ? 'Inquiry / Valuation' : 'Request Written Quote'}
          </button>
          <button
            type="button"
            onClick={() => setBookingTab('appointment')}
            className="flex-1 py-2 px-3 text-center whitespace-nowrap transition-colors flex items-center justify-center gap-1.5"
            style={{
              backgroundColor:
                bookingTab === 'appointment'
                  ? darkSurface
                    ? '#FFFFFF'
                    : tokens.primaryColor
                  : 'transparent',
              color:
                bookingTab === 'appointment'
                  ? darkSurface
                    ? '#0F172A'
                    : '#FFFFFF'
                  : subClr,
              borderRadius: tokens.radiusScale === 'sharp' ? '0px' : '6px',
            }}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{isRealEstateBiz ? 'Schedule Viewing' : 'Book Time Slot'}</span>
          </button>
        </div>

        {bookingTab === 'quote' ? (
          formSubmittedMessage ? (
            <div className="py-8 text-center space-y-3">
              <div
                className="w-10 h-10 mx-auto flex items-center justify-center rounded-full"
                style={{ backgroundColor: tokens.accentColor, color: '#FFFFFF' }}
              >
                <Check className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium" style={{ color: headingClr }}>
                {formSubmittedMessage}
              </p>
              <button
                type="button"
                onClick={() => setFormSubmittedMessage('')}
                className="text-xs underline"
                style={{ color: subClr }}
              >
                Submit another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              {formError && (
                <div className="text-xs text-red-500 font-medium">{formError}</div>
              )}
              {formFields.map((field) => (
                <div key={field.name}>
                  <label
                    className="block text-xs font-medium mb-1"
                    style={{ color: headingClr }}
                  >
                    {field.label} {field.required ? '*' : ''}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      value={formAnswers[field.name] || ''}
                      onChange={(e) =>
                        setFormAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className={`w-full px-3 py-2 text-xs border focus:outline-none ${radiusCls}`}
                      style={inputStyle}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      required={field.required}
                      value={formAnswers[field.name] || ''}
                      onChange={(e) =>
                        setFormAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className={`w-full h-10 px-3 text-xs border focus:outline-none ${radiusCls}`}
                      style={inputStyle}
                    >
                      <option value="">Select...</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt} style={{ color: '#0F172A' }}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={
                        field.type === 'email'
                          ? 'email'
                          : field.type === 'phone'
                            ? 'tel'
                            : field.type === 'date'
                              ? 'date'
                              : 'text'
                      }
                      required={field.required}
                      value={formAnswers[field.name] || ''}
                      onChange={(e) =>
                        setFormAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      className={`w-full h-10 px-3 text-xs border focus:outline-none ${radiusCls}`}
                      style={{
                        ...inputStyle,
                        ...(field.type === 'date'
                          ? { colorScheme: darkSurface ? 'dark' : 'light' }
                          : {}),
                      }}
                    />
                  )}
                </div>
              ))}
              <button
                type="submit"
                disabled={formSubmitting}
                className="w-full h-11 text-xs font-semibold tracking-wide transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                style={buildButtonStyle(tokens, darkSurface ? 'contrast' : 'primary')}
              >
                {formSubmitting
                  ? 'Sending Request...'
                  : attachedForm?.submitLabel || 'Request Written Estimate'}
              </button>
            </form>
          )
        ) : bookConfirmation ? (
          <div className="py-8 text-center space-y-3">
            <div
              className="w-10 h-10 mx-auto flex items-center justify-center rounded-full"
              style={{ backgroundColor: tokens.accentColor, color: '#FFFFFF' }}
            >
              <Check className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium" style={{ color: headingClr }}>
              {bookConfirmation}
            </p>
            <button
              type="button"
              onClick={() => setBookConfirmation('')}
              className="text-xs underline"
              style={{ color: subClr }}
            >
              Book another consultation
            </button>
          </div>
        ) : (
          <form onSubmit={handleBookingSubmit} className="space-y-3">
            {bookError && <div className="text-xs text-red-500 font-medium">{bookError}</div>}
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: headingClr }}>
                Select Available Window
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(openSlots.length > 0
                  ? openSlots.slice(0, 4)
                  : [
                      {
                        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
                        endsAt: new Date(Date.now() + 88_200_000).toISOString(),
                        label: 'Tomorrow · 10:00 AM',
                      },
                      {
                        startsAt: new Date(Date.now() + 93_600_000).toISOString(),
                        endsAt: new Date(Date.now() + 95_400_000).toISOString(),
                        label: 'Tomorrow · 2:00 PM',
                      },
                    ]
                ).map((slot) => {
                  const active = (selectedSlot || openSlots[0]?.startsAt) === slot.startsAt;
                  return (
                    <button
                      key={slot.startsAt}
                      type="button"
                      onClick={() => setSelectedSlot(slot.startsAt)}
                      className={`px-3 py-2 text-left text-[11px] font-medium border transition-colors ${radiusCls}`}
                      style={{
                        borderColor: active ? tokens.accentColor : cardBorder,
                        backgroundColor: active
                          ? darkSurface
                            ? 'rgba(255,255,255,0.14)'
                            : '#FFFFFF'
                          : 'transparent',
                        color: headingClr,
                      }}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={bookName}
                onChange={(e) => setBookName(e.target.value)}
                className={`h-9 px-3 text-xs border focus:outline-none ${radiusCls}`}
                style={inputStyle}
              />
              <input
                type="tel"
                required
                placeholder="Phone *"
                value={bookPhone}
                onChange={(e) => setBookPhone(e.target.value)}
                className={`h-9 px-3 text-xs border focus:outline-none ${radiusCls}`}
                style={inputStyle}
              />
            </div>
            <input
              type="email"
              required
              placeholder="Email Address *"
              value={bookEmail}
              onChange={(e) => setBookEmail(e.target.value)}
              className={`w-full h-9 px-3 text-xs border focus:outline-none ${radiusCls}`}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Address or project summary"
              value={bookNotes}
              onChange={(e) => setBookNotes(e.target.value)}
              className={`w-full h-9 px-3 text-xs border focus:outline-none ${radiusCls}`}
              style={inputStyle}
            />
            <button
              type="submit"
              disabled={bookSubmitting}
              className="w-full h-11 text-xs font-semibold tracking-wide transition-opacity hover:opacity-90 cursor-pointer"
              style={buildButtonStyle(tokens, darkSurface ? 'contrast' : 'primary')}
            >
              {bookSubmitting ? 'Reserving Slot...' : 'Confirm Consultation Window'}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div
      id="site-top-anchor"
      className="w-full min-h-full selection:bg-slate-900 selection:text-white relative"
      style={{
        backgroundColor: tokens.backgroundColor,
        color: tokens.textColor,
        fontFamily: tokens.bodyFont,
      }}
    >
      {/* Header Architecture (Top Bar Contract: Brand + <=5 Links + All Pages Menu + Primary CTA) */}
      <header
        className={`${tokens.headerStyle === 'conversion_sticky' ? 'sticky top-0 z-30' : 'relative z-20'} border-b`}
        style={{
          backgroundColor:
            tokens.headerStyle === 'conversion_sticky'
              ? tokens.contrastBgColor
              : tokens.backgroundColor,
          color:
            tokens.headerStyle === 'conversion_sticky'
              ? tokens.contrastTextColor
              : tokens.textColor,
          borderColor:
            tokens.headerStyle === 'conversion_sticky'
              ? 'rgba(255,255,255,0.12)'
              : tokens.borderColor,
        }}
      >
        <div className="max-w-[1220px] mx-auto px-6 h-16 md:h-20 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleNavigatePage('home')}
            className="inline-flex items-center gap-2.5 text-left font-bold tracking-tight text-base md:text-lg whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: tokens.displayFont }}
          >
            {renderBrandMark(30)}
            <span>{website.name}</span>
          </button>

          {!isCompactViewport && (
            <nav className="hidden md:flex items-center gap-6">
              {navLinks.map((item) => {
                const isActive = activePage.slug === item.slug;
                return (
                  <button
                    key={`${item.slug}-${item.label}`}
                    type="button"
                    onClick={() => handleNavigatePage(item.slug)}
                    className="text-xs font-medium tracking-wide whitespace-nowrap transition-opacity hover:opacity-75 cursor-pointer"
                    style={{
                      opacity: isActive ? 1 : 0.78,
                      borderBottom: isActive
                        ? `1.5px solid ${tokens.accentColor}`
                        : '1.5px solid transparent',
                      paddingBottom: '2px',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}

              {pages.length > 5 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAllPagesMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium tracking-wide whitespace-nowrap transition-opacity hover:opacity-80 cursor-pointer"
                    style={{ opacity: allPagesMenuOpen ? 1 : 0.85 }}
                  >
                    <span>All Pages ({pages.length})</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${allPagesMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {allPagesMenuOpen && (
                    <div
                      className="absolute right-0 mt-3 w-64 rounded-xl border shadow-xl py-2 z-50 max-h-80 overflow-y-auto"
                      style={{
                        backgroundColor: tokens.backgroundColor,
                        color: tokens.textColor,
                        borderColor: tokens.borderColor,
                      }}
                    >
                      {pages.map((p) => {
                        const current = activePage.slug === p.slug;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleNavigatePage(p.slug)}
                            className="w-full px-4 py-2 text-left text-xs font-medium flex items-center justify-between hover:bg-slate-100/80 cursor-pointer"
                            style={{
                              color: current ? tokens.accentColor : tokens.textColor,
                              fontWeight: current ? 700 : 500,
                            }}
                          >
                            <span>{p.title}</span>
                            {current && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          )}

          <div className="flex items-center gap-3 shrink-0">
            {!isCompactViewport && cleanPhoneHref && tokens.headerStyle === 'conversion_sticky' && (
              <a
                href={cleanPhoneHref}
                className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap tabular-nums hover:opacity-80"
              >
                <Phone className="w-3.5 h-3.5" style={{ color: tokens.accentColor }} />
                <span>{footer.phone}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => handleNavigatePage(navCta.slug)}
              className={`${isCompactViewport ? 'hidden' : 'hidden sm:inline-flex'} items-center gap-1.5 px-4 h-10 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90 cursor-pointer`}
              style={
                tokens.headerStyle === 'conversion_sticky'
                  ? buildButtonStyle(tokens, 'contrast')
                  : buildButtonStyle(tokens, 'primary')
              }
            >
              <span>{navCta.label}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle site menu"
              className={`${isCompactViewport ? 'inline-flex' : 'inline-flex md:hidden'} p-2 border`}
              style={{
                borderColor:
                  tokens.headerStyle === 'conversion_sticky'
                    ? 'rgba(255,255,255,0.2)'
                    : tokens.borderColor,
              }}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="px-6 py-4 border-t space-y-2.5"
            style={{
              backgroundColor: tokens.backgroundColor,
              color: tokens.textColor,
              borderColor: tokens.borderColor,
            }}
          >
            {pages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleNavigatePage(p.slug)}
                className="block w-full text-left py-2 text-sm font-medium border-b"
                style={{ borderColor: tokens.borderColor }}
              >
                {p.title}
              </button>
            ))}
            <div className="pt-2 flex flex-wrap gap-2">
              {cleanPhoneHref && (
                <a
                  href={cleanPhoneHref}
                  className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold border"
                  style={{ borderColor: tokens.borderColor }}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{footer.phone}</span>
                </a>
              )}
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold border text-emerald-700 border-emerald-200 bg-emerald-50"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => handleNavigatePage(navCta.slug)}
                className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold"
                style={buildButtonStyle(tokens, 'primary')}
              >
                <span>{navCta.label}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Sections Loop */}
      <main>
        {activePage.sections.map((section, idx) => {
          const isContrast = section.tone === 'contrast';
          const isSurface = section.tone === 'surface';
          const sectionBg = isContrast
            ? tokens.contrastBgColor
            : isSurface
              ? tokens.surfaceColor
              : tokens.backgroundColor;
          const sectionText = isContrast ? tokens.contrastTextColor : tokens.textColor;
          const sectionMuted = isContrast ? 'rgba(255,255,255,0.72)' : tokens.mutedTextColor;
          const sectionBorder = isContrast ? 'rgba(255,255,255,0.14)' : tokens.borderColor;
          const isSelected = editable && selectedSectionId === section.id;

          return (
            <section
              key={section.id}
              id={section.type === 'lead_form' || section.type === 'appointment' ? 'quote-form' : section.type}
              draggable={editable}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                if (editable) e.preventDefault();
              }}
              onDrop={() => {
                if (editable && dragIndex !== null && dragIndex !== idx && onReorderSections) {
                  onReorderSections(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onClick={() => {
                if (editable && onSelectSection) onSelectSection(section.id);
              }}
              className={`relative border-b transition-shadow ${resolvePaddingClass(section.spacing, tokens.spacingScale)} ${
                editable ? 'cursor-pointer hover:ring-1 hover:ring-blue-400/70' : ''
              } ${isSelected ? 'ring-2 ring-blue-600 ring-inset' : ''}`}
              style={{
                backgroundColor: sectionBg,
                color: sectionText,
                borderColor: sectionBorder,
              }}
            >
              {/* Visual Editor Micro-Controls */}
              {editable && (
                <div
                  className={`absolute top-2.5 right-3 z-20 flex items-center gap-1 bg-slate-900/95 text-white px-2 py-1 rounded-md shadow-md text-[11px] ${
                    isSelected ? 'opacity-100' : 'opacity-0 hover:opacity-100'
                  } transition-opacity`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="cursor-grab text-slate-400 px-0.5" title="Drag to reorder">
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-mono uppercase tracking-wider text-[10px] text-slate-300 px-1">
                    {section.type}
                  </span>
                  {idx > 0 && onReorderSections && (
                    <button
                      type="button"
                      onClick={() => onReorderSections(idx, idx - 1)}
                      title="Move Up"
                      className="p-1 hover:bg-slate-700 rounded"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                  )}
                  {idx < activePage.sections.length - 1 && onReorderSections && (
                    <button
                      type="button"
                      onClick={() => onReorderSections(idx, idx + 1)}
                      title="Move Down"
                      className="p-1 hover:bg-slate-700 rounded"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  )}
                  {(section.media || section.type === 'hero' || section.type === 'about') &&
                    onRequestMediaPick && (
                      <button
                        type="button"
                        onClick={() => onRequestMediaPick(section.id)}
                        title="Change Photo"
                        className="p-1 hover:bg-slate-700 rounded text-blue-300"
                      >
                        <ImageIcon className="w-3 h-3" />
                      </button>
                    )}
                  {onDuplicateSection && (
                    <button
                      type="button"
                      onClick={() => onDuplicateSection(section.id)}
                      title="Duplicate Section"
                      className="p-1 hover:bg-slate-700 rounded"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  )}
                  {onDeleteSection && activePage.sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteSection(section.id)}
                      title="Delete Section"
                      className="p-1 hover:bg-red-600 rounded text-red-300 hover:text-white"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              <div className="max-w-[1220px] mx-auto">
                {/* 1. HERO SECTION */}
                {section.type === 'hero' && (
                  <div
                    className={
                      section.layout === 'centered_minimal'
                        ? 'max-w-4xl mx-auto text-center space-y-8'
                        : `grid grid-cols-1 ${isCompactViewport ? '' : 'lg:grid-cols-12'} gap-10 lg:gap-12 items-center`
                    }
                  >
                    <div
                      className={
                        section.layout === 'centered_minimal'
                          ? 'space-y-5'
                          : `${isCompactViewport ? '' : section.layout === 'bold_capture' && section.showFormWidget ? 'lg:col-span-7' : 'lg:col-span-6'} space-y-5`
                      }
                    >
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: isContrast ? tokens.accentColor : tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h1
                        contentEditable={editable}
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          editable &&
                          onUpdateSectionInline?.(section.id, {
                            heading: e.currentTarget.textContent || section.heading,
                          })
                        }
                        className="font-semibold tracking-tight leading-[1.08]"
                        style={{
                          fontFamily: tokens.displayFont,
                          fontSize:
                            tokens.conceptId === 'luxury_editorial'
                              ? isCompactViewport
                                ? '2rem'
                                : 'clamp(2.3rem, 4.2vw, 3.6rem)'
                              : isCompactViewport
                                ? '1.9rem'
                                : 'clamp(2.1rem, 3.6vw, 3.1rem)',
                          textWrap: 'balance',
                        }}
                      >
                        {section.heading}
                      </h1>
                      {section.subheading && (
                        <p
                          contentEditable={editable}
                          suppressContentEditableWarning
                          onBlur={(e) =>
                            editable &&
                            onUpdateSectionInline?.(section.id, {
                              subheading: e.currentTarget.textContent || section.subheading,
                            })
                          }
                          className={`text-base leading-relaxed ${
                            section.layout === 'centered_minimal' ? 'max-w-2xl mx-auto' : 'max-w-xl'
                          }`}
                          style={{ color: sectionMuted }}
                        >
                          {section.subheading}
                        </p>
                      )}

                      <div
                        className={`pt-2 flex flex-wrap items-center gap-3.5 ${
                          section.layout === 'centered_minimal' ? 'justify-center' : ''
                        }`}
                      >
                        {section.ctaLabel && (
                          <button
                            type="button"
                            onClick={() => {
                              const q = document.getElementById('quote-form');
                              if (q) q.scrollIntoView({ behavior: 'smooth' });
                              else handleNavigatePage('contact');
                            }}
                            className="inline-flex items-center gap-2 px-6 h-12 text-xs font-semibold tracking-wide transition-opacity hover:opacity-90 cursor-pointer"
                            style={buildButtonStyle(tokens, isContrast ? 'contrast' : 'primary')}
                          >
                            <span>{section.ctaLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {cleanPhoneHref ? (
                          <a
                            href={cleanPhoneHref}
                            className="inline-flex items-center gap-2 px-5 h-12 text-xs font-semibold tabular-nums transition-opacity hover:opacity-80"
                            style={{
                              ...buildButtonStyle(tokens, 'secondary'),
                              color: isContrast ? '#FFFFFF' : tokens.textColor,
                              borderColor: isContrast ? 'rgba(255,255,255,0.28)' : tokens.borderColor,
                            }}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call {footer.phone}</span>
                          </a>
                        ) : (
                          section.secondaryCtaLabel && (
                            <button
                              type="button"
                              onClick={() => handleNavigatePage('services')}
                              className="inline-flex items-center gap-2 px-5 h-12 text-xs font-semibold cursor-pointer"
                              style={{
                                ...buildButtonStyle(tokens, 'secondary'),
                                color: isContrast ? '#FFFFFF' : tokens.textColor,
                                borderColor: isContrast ? 'rgba(255,255,255,0.28)' : tokens.borderColor,
                              }}
                            >
                              <span>{section.secondaryCtaLabel}</span>
                            </button>
                          )
                        )}
                        {whatsappHref && (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-5 h-12 text-xs font-semibold transition-opacity hover:opacity-90"
                            style={{
                              borderRadius: tokens.radiusScale === 'sharp' ? '0px' : '8px',
                              backgroundColor: '#16A34A',
                              color: '#FFFFFF',
                            }}
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>WhatsApp Us</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {section.layout === 'bold_capture' && section.showFormWidget ? (
                      <div className={isCompactViewport ? '' : 'lg:col-span-5'}>
                        {renderLeadOrBookingCard(isContrast)}
                      </div>
                    ) : (
                      section.media && (
                        <div
                          className={
                            section.layout === 'centered_minimal'
                              ? 'w-full'
                              : isCompactViewport
                                ? ''
                                : 'lg:col-span-6'
                          }
                        >
                          <div
                            className={`overflow-hidden border ${radiusCls} relative group`}
                            style={{ borderColor: sectionBorder }}
                          >
                            <img
                              src={section.media.url}
                              alt={section.media.alt}
                              decoding="async"
                              fetchPriority="high"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_IMAGE;
                              }}
                              className="w-full h-72 md:h-[420px] object-cover block"
                            />
                            {section.media.caption && (
                              <div
                                className="px-4 py-2 text-[11px] border-t flex items-center justify-between gap-2"
                                style={{
                                  backgroundColor: isContrast
                                    ? 'rgba(0,0,0,0.45)'
                                    : tokens.surfaceColor,
                                  borderColor: sectionBorder,
                                  color: sectionMuted,
                                }}
                              >
                                <span className="truncate">{section.media.caption}</span>
                                {editable && onRequestMediaPick && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRequestMediaPick(section.id);
                                    }}
                                    className="text-blue-600 font-semibold whitespace-nowrap hover:underline"
                                  >
                                    Replace Photo
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* 2. TRUST / STANDARDS RIBBON */}
                {section.type === 'trust_bar' && section.stats && (
                  <div
                    className={`grid ${
                      isCompactViewport ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'
                    } gap-6`}
                  >
                    {section.stats.map((st, sIdx) => (
                      <div
                        key={`${st.value}-${sIdx}`}
                        className="pl-4 border-l"
                        style={{ borderColor: tokens.accentColor }}
                      >
                        <div
                          className="text-lg md:text-xl font-bold tracking-tight tabular-nums"
                          style={{ fontFamily: tokens.displayFont }}
                        >
                          {st.value}
                        </div>
                        <div className="text-xs mt-1" style={{ color: sectionMuted }}>
                          {st.label}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2.5. PROPERTY LISTINGS & SEARCH FILTER SECTION (Real Estate Portfolio) */}
                {section.type === 'property_listings' && (() => {
                  const propCardBg = isContrast ? 'rgba(255,255,255,0.06)' : tokens.surfaceColor;
                  const allProps =
                    section.properties && section.properties.length > 0
                      ? section.properties
                      : buildDemoPropertiesForCity(
                          footer.serviceAreas?.[0] || footer.address || website.name || 'Mombasa',
                        );

                  const filteredProps = allProps.filter((p) => {
                    if (showSavedOnly && !savedPropertyIds.includes(p.id)) return false;
                    if (propStatusFilter !== 'All' && p.status !== propStatusFilter) return false;
                    if (propTypeFilter !== 'All' && p.propertyType !== propTypeFilter) return false;
                    if (propBedroomsFilter !== 'All') {
                      const minBeds = parseInt(propBedroomsFilter, 10);
                      if (p.bedrooms < minBeds) return false;
                    }
                    if (propSearchTerm.trim()) {
                      const q = propSearchTerm.toLowerCase().trim();
                      const matchName = p.name.toLowerCase().includes(q);
                      const matchLoc = p.location.toLowerCase().includes(q);
                      const matchDesc = p.description.toLowerCase().includes(q);
                      const matchFeat = (p.features || []).some((f) => f.toLowerCase().includes(q));
                      const matchType = p.propertyType.toLowerCase().includes(q);
                      if (!matchName && !matchLoc && !matchDesc && !matchFeat && !matchType) return false;
                    }
                    return true;
                  });

                  return (
                    <div className="space-y-8">
                      {/* Section Header with Saved Toggle */}
                      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                        <div className="max-w-2xl space-y-3">
                          {section.eyebrow && (
                            <div
                              className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                              style={{ color: tokens.accentColor }}
                            >
                              {section.eyebrow}
                            </div>
                          )}
                          <h2
                            contentEditable={editable}
                            suppressContentEditableWarning
                            onBlur={(e) =>
                              editable &&
                              onUpdateSectionInline?.(section.id, {
                                heading: e.currentTarget.textContent || section.heading,
                              })
                            }
                            className="text-2xl md:text-4xl font-semibold tracking-tight leading-tight"
                            style={{ fontFamily: tokens.displayFont, textWrap: 'balance' }}
                          >
                            {section.heading}
                          </h2>
                          {section.subheading && (
                            <p className="text-sm md:text-base leading-relaxed" style={{ color: sectionMuted }}>
                              {section.subheading}
                            </p>
                          )}
                        </div>

                        {/* Favorites Badge */}
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowSavedOnly((v) => !v)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-all flex items-center gap-2 ${
                              showSavedOnly ? 'ring-2 ring-amber-400' : ''
                            }`}
                            style={{
                              borderColor: showSavedOnly ? tokens.accentColor : sectionBorder,
                              backgroundColor: showSavedOnly ? tokens.accentColor : 'transparent',
                              color: showSavedOnly ? '#FFFFFF' : sectionText,
                            }}
                          >
                            <Heart className={`w-3.5 h-3.5 ${showSavedOnly ? 'fill-current text-white' : ''}`} />
                            <span>Saved Properties ({savedPropertyIds.length})</span>
                          </button>
                        </div>
                      </div>

                      {/* Interactive Filter Toolbar */}
                      <div
                        className="p-4 md:p-5 rounded-xl border backdrop-blur-sm shadow-sm space-y-3"
                        style={{ backgroundColor: propCardBg, borderColor: sectionBorder }}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
                          {/* Search Input */}
                          <div className="sm:col-span-2 lg:col-span-4 relative">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                            <input
                              type="text"
                              value={propSearchTerm}
                              onChange={(e) => setPropSearchTerm(e.target.value)}
                              placeholder="Search Nyali, villa, ocean, pool, penthouse..."
                              className="w-full pl-9 pr-7 py-2 text-xs rounded-lg border bg-transparent focus:outline-none focus:ring-1"
                              style={{
                                borderColor: sectionBorder,
                                color: sectionText,
                              }}
                            />
                            {propSearchTerm && (
                              <button
                                type="button"
                                onClick={() => setPropSearchTerm('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs opacity-50 hover:opacity-100"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Property Type Filter */}
                          <div className="sm:col-span-1 lg:col-span-3">
                            <select
                              value={propTypeFilter}
                              onChange={(e) => setPropTypeFilter(e.target.value)}
                              className="w-full px-3 py-2 text-xs rounded-lg border bg-transparent focus:outline-none"
                              style={{
                                borderColor: sectionBorder,
                                color: sectionText,
                                backgroundColor: isContrast ? '#1E293B' : '#FFFFFF',
                              }}
                            >
                              <option value="All">All Property Types</option>
                              <option value="Villa">Villas & Estates</option>
                              <option value="Apartment">Apartments & Suites</option>
                              <option value="Beachfront">Beachfront / Waterfront</option>
                              <option value="Penthouse">Penthouses</option>
                            </select>
                          </div>

                          {/* Status Filter */}
                          <div className="sm:col-span-1 lg:col-span-2">
                            <select
                              value={propStatusFilter}
                              onChange={(e) => setPropStatusFilter(e.target.value)}
                              className="w-full px-3 py-2 text-xs rounded-lg border bg-transparent focus:outline-none"
                              style={{
                                borderColor: sectionBorder,
                                color: sectionText,
                                backgroundColor: isContrast ? '#1E293B' : '#FFFFFF',
                              }}
                            >
                              <option value="All">All Statuses</option>
                              <option value="For Sale">For Sale</option>
                              <option value="For Rent">For Rent</option>
                            </select>
                          </div>

                          {/* Bedrooms Filter */}
                          <div className="sm:col-span-1 lg:col-span-2">
                            <select
                              value={propBedroomsFilter}
                              onChange={(e) => setPropBedroomsFilter(e.target.value)}
                              className="w-full px-3 py-2 text-xs rounded-lg border bg-transparent focus:outline-none"
                              style={{
                                borderColor: sectionBorder,
                                color: sectionText,
                                backgroundColor: isContrast ? '#1E293B' : '#FFFFFF',
                              }}
                            >
                              <option value="All">All Bedrooms</option>
                              <option value="2">2+ Bedrooms</option>
                              <option value="3">3+ Bedrooms</option>
                              <option value="4">4+ Bedrooms</option>
                              <option value="5">5+ Bedrooms</option>
                            </select>
                          </div>

                          {/* Reset Button */}
                          <div className="sm:col-span-1 lg:col-span-1 flex justify-end">
                            {(propSearchTerm || propTypeFilter !== 'All' || propStatusFilter !== 'All' || propBedroomsFilter !== 'All' || showSavedOnly) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPropSearchTerm('');
                                  setPropTypeFilter('All');
                                  setPropStatusFilter('All');
                                  setPropBedroomsFilter('All');
                                  setShowSavedOnly(false);
                                }}
                                className="text-[11px] underline opacity-70 hover:opacity-100 whitespace-nowrap"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Summary of Active Filters */}
                        <div className="flex items-center justify-between text-[11px]" style={{ color: sectionMuted }}>
                          <span>Showing <strong>{filteredProps.length}</strong> of {allProps.length} luxury properties</span>
                          {showSavedOnly && <span>Filtered by saved favorites</span>}
                        </div>
                      </div>

                      {/* Properties Grid */}
                      {filteredProps.length === 0 ? (
                        <div
                          className="p-10 text-center rounded-xl border space-y-3"
                          style={{ backgroundColor: propCardBg, borderColor: sectionBorder }}
                        >
                          <Search className="w-8 h-8 mx-auto opacity-40" />
                          <div className="font-semibold" style={{ color: sectionText }}>
                            No properties found matching your criteria
                          </div>
                          <p className="text-xs max-w-md mx-auto" style={{ color: sectionMuted }}>
                            Try clearing your search keyword, adjusting bedroom filters, or turning off the saved favorites filter.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setPropSearchTerm('');
                              setPropTypeFilter('All');
                              setPropStatusFilter('All');
                              setPropBedroomsFilter('All');
                              setShowSavedOnly(false);
                            }}
                            className="px-4 py-2 text-xs font-semibold rounded-lg text-white"
                            style={{ backgroundColor: tokens.accentColor }}
                          >
                            Reset All Filters
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`grid ${
                            isCompactViewport
                              ? 'grid-cols-1'
                              : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                          } gap-6 md:gap-7`}
                        >
                          {filteredProps.map((prop) => {
                            const isSaved = savedPropertyIds.includes(prop.id);
                            return (
                              <div
                                key={prop.id}
                                className="group flex flex-col rounded-xl overflow-hidden border transition-all duration-300 hover:shadow-2xl hover:-translate-y-1"
                                style={{
                                  backgroundColor: propCardBg,
                                  borderColor: sectionBorder,
                                }}
                              >
                                {/* Media Container with Badges */}
                                <div
                                  className="relative aspect-[16/10] overflow-hidden bg-slate-900 cursor-pointer"
                                  onClick={() => {
                                    setSelectedPropertyModal(prop);
                                    setPropertyModalGalleryIdx(0);
                                    setPropModalInquirySent(false);
                                  }}
                                >
                                  <img
                                    src={prop.imageUrl}
                                    alt={prop.name}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE;
                                    }}
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 pointer-events-none" />

                                  {/* Top Badges */}
                                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-auto">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span
                                        className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded shadow text-white"
                                        style={{
                                          backgroundColor:
                                            prop.status === 'For Sale' ? tokens.accentColor : '#0F172A',
                                        }}
                                      >
                                        {prop.status}
                                      </span>
                                      <span className="px-2 py-1 text-[10px] font-medium bg-black/60 backdrop-blur-xs text-white rounded">
                                        {prop.propertyType}
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={(e) => toggleSaveProperty(prop.id, e)}
                                      className="w-8 h-8 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white hover:bg-black/80 transition-colors shadow"
                                      title={isSaved ? 'Remove from saved' : 'Save property'}
                                    >
                                      <Heart
                                        className={`w-4 h-4 ${
                                          isSaved ? 'fill-rose-500 text-rose-500' : 'text-white'
                                        }`}
                                      />
                                    </button>
                                  </div>

                                  {/* Bottom Price in Image */}
                                  <div className="absolute bottom-3 left-3 right-3 flex items-baseline justify-between pointer-events-none">
                                    <div
                                      className="text-lg md:text-xl font-bold tracking-tight text-white drop-shadow"
                                      style={{ fontFamily: tokens.displayFont }}
                                    >
                                      {prop.priceFormatted}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-300 bg-black/40 px-1.5 py-0.5 rounded">
                                      REF #{prop.id.toUpperCase()}
                                    </div>
                                  </div>
                                </div>

                                {/* Content Body */}
                                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                                  <div className="space-y-2">
                                    <div
                                      className="flex items-center gap-1.5 text-xs font-medium"
                                      style={{ color: tokens.accentColor }}
                                    >
                                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">{prop.location}</span>
                                    </div>

                                    <h3
                                      className="text-base font-semibold leading-snug line-clamp-1 cursor-pointer hover:underline"
                                      style={{ color: sectionText }}
                                      onClick={() => {
                                        setSelectedPropertyModal(prop);
                                        setPropertyModalGalleryIdx(0);
                                        setPropModalInquirySent(false);
                                      }}
                                    >
                                      {prop.name}
                                    </h3>

                                    <p className="text-xs leading-relaxed line-clamp-2" style={{ color: sectionMuted }}>
                                      {prop.description}
                                    </p>
                                  </div>

                                  {/* Specifications Strip */}
                                  <div
                                    className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-lg border text-xs"
                                    style={{
                                      backgroundColor: isContrast ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
                                      borderColor: sectionBorder,
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <BedDouble className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                      <span className="font-medium truncate">{prop.bedrooms} Beds</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <Bath className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                      <span className="font-medium truncate">{prop.bathrooms} Baths</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <Layers className="w-3.5 h-3.5 opacity-60 shrink-0" />
                                      <span className="font-medium truncate">
                                        {prop.sqft ? `${prop.sqft.toLocaleString()} sqft` : 'Private Estate'}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Feature Tags */}
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {(prop.features || []).slice(0, 3).map((feat, fIdx) => (
                                      <span
                                        key={fIdx}
                                        className="text-[10px] px-2 py-0.5 rounded-full border opacity-80 truncate max-w-[140px]"
                                        style={{ borderColor: sectionBorder, color: sectionMuted }}
                                      >
                                        {feat}
                                      </span>
                                    ))}
                                  </div>

                                  {/* Actions */}
                                  <div className="pt-2 flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedPropertyModal(prop);
                                        setPropertyModalGalleryIdx(0);
                                        setPropModalInquirySent(false);
                                      }}
                                      className="flex-1 py-2 px-3 text-xs font-semibold text-center rounded-lg border transition-all flex items-center justify-center gap-1.5 hover:opacity-90"
                                      style={{
                                        borderColor: sectionBorder,
                                        color: sectionText,
                                        backgroundColor: isContrast ? 'rgba(255,255,255,0.08)' : '#FFFFFF',
                                      }}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>View Details</span>
                                    </button>

                                    {footer.whatsappNumber && (
                                      <a
                                        href={buildPropertyWhatsAppHref(prop)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="py-2 px-3 text-xs font-semibold rounded-lg text-white transition-opacity hover:opacity-90 flex items-center gap-1.5 shrink-0 shadow-sm"
                                        style={{ backgroundColor: '#25D366' }}
                                        title={`WhatsApp inquiry for ${prop.name}`}
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">WhatsApp</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 3. SERVICES / FEATURES (Distinct layouts: numbered_list vs bento_asymmetric vs grid_cards) */}
                {(section.type === 'services' || section.type === 'features') && (
                  <div className="space-y-10">
                    <div className="max-w-2xl space-y-3">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        contentEditable={editable}
                        suppressContentEditableWarning
                        onBlur={(e) =>
                          editable &&
                          onUpdateSectionInline?.(section.id, {
                            heading: e.currentTarget.textContent || section.heading,
                          })
                        }
                        className="text-2xl md:text-4xl font-semibold tracking-tight leading-tight"
                        style={{ fontFamily: tokens.displayFont, textWrap: 'balance' }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-sm md:text-base leading-relaxed" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}
                    </div>

                    {section.layout === 'numbered_list' ? (
                      <div className="divide-y border-y" style={{ borderColor: sectionBorder }}>
                        {(section.items || []).map((item, i) => (
                          <div
                            key={`${item.title}-${i}`}
                            className={`py-7 grid ${
                              isCompactViewport ? 'grid-cols-1 gap-3' : 'grid-cols-1 md:grid-cols-12 gap-6'
                            } items-baseline`}
                          >
                            <div
                              className="md:col-span-2 text-xs font-mono uppercase tracking-widest"
                              style={{ color: tokens.accentColor }}
                            >
                              0{i + 1} {item.tag ? `· ${item.tag}` : ''}
                            </div>
                            <div className="md:col-span-4">
                              <h3
                                className="text-lg font-semibold"
                                style={{ fontFamily: tokens.displayFont }}
                              >
                                {item.title}
                              </h3>
                            </div>
                            <div className="md:col-span-6 text-sm leading-relaxed" style={{ color: sectionMuted }}>
                              {item.description}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : section.layout === 'bento_asymmetric' ? (
                      <div
                        className={`grid ${
                          isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'
                        } gap-5`}
                      >
                        {(section.items || []).map((item, i) => {
                          const spanClass =
                            !isCompactViewport && (i === 0 || i === 3)
                              ? 'md:col-span-7'
                              : !isCompactViewport
                                ? 'md:col-span-5'
                                : '';
                          const serviceWaHref = buildWhatsAppHref('general', item.title);
                          return (
                            <div
                              key={`${item.title}-${i}`}
                              className={`${spanClass} overflow-hidden border flex flex-col justify-between ${radiusCls}`}
                              style={{
                                backgroundColor:
                                  i === 0 ? tokens.surfaceColor : tokens.backgroundColor,
                                borderColor: sectionBorder,
                              }}
                            >
                              {item.imageUrl && (
                                <img
                                  src={item.imageUrl}
                                  alt={item.imageAlt || item.title}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-full h-44 object-cover block border-b"
                                  style={{ borderColor: sectionBorder }}
                                />
                              )}
                              <div className="p-6 md:p-7 flex-1 flex flex-col justify-between gap-4">
                                <div className="space-y-2.5">
                                  {item.tag && (
                                    <div
                                      className="text-[11px] font-semibold uppercase tracking-widest"
                                      style={{ color: tokens.accentColor }}
                                    >
                                      {item.tag}
                                    </div>
                                  )}
                                  <h3
                                    className="text-lg md:text-xl font-semibold leading-snug"
                                    style={{ fontFamily: tokens.displayFont }}
                                  >
                                    {item.title}
                                  </h3>
                                  <p className="text-sm leading-relaxed" style={{ color: sectionMuted }}>
                                    {item.description}
                                  </p>
                                </div>
                                {(item.ctaLabel || serviceWaHref) && (
                                  <div className="flex flex-wrap items-center gap-3 pt-1">
                                    {item.ctaLabel && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setFormAnswers((prev) => ({
                                            ...prev,
                                            service_required: item.title,
                                          }));
                                          const q = document.getElementById('quote-form');
                                          if (q) q.scrollIntoView({ behavior: 'smooth' });
                                          else handleNavigatePage('contact', item.title);
                                        }}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-75 cursor-pointer"
                                        style={{ color: tokens.primaryColor }}
                                      >
                                        <span>{item.ctaLabel}</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {serviceWaHref && (
                                      <a
                                        href={serviceWaHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        <span>WhatsApp Quote</span>
                                      </a>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div
                        className={`grid ${
                          isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                        } gap-6`}
                      >
                        {(section.items || []).map((item, i) => {
                          const serviceWaHref = buildWhatsAppHref('general', item.title);
                          return (
                            <div
                              key={`${item.title}-${i}`}
                              className={`overflow-hidden border flex flex-col justify-between ${radiusCls}`}
                              style={{ backgroundColor: tokens.surfaceColor, borderColor: sectionBorder }}
                            >
                              {item.imageUrl && (
                                <img
                                  src={item.imageUrl}
                                  alt={item.imageAlt || item.title}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-full h-48 object-cover block border-b"
                                  style={{ borderColor: sectionBorder }}
                                />
                              )}
                              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                                <div className="space-y-2.5">
                                  {item.tag && (
                                    <div
                                      className="text-[11px] font-semibold uppercase tracking-widest"
                                      style={{ color: tokens.accentColor }}
                                    >
                                      {item.tag}
                                    </div>
                                  )}
                                  <h3
                                    className="text-lg font-semibold"
                                    style={{ fontFamily: tokens.displayFont }}
                                  >
                                    {item.title}
                                  </h3>
                                  <p className="text-sm leading-relaxed" style={{ color: sectionMuted }}>
                                    {item.description}
                                  </p>
                                </div>
                                {(item.ctaLabel || serviceWaHref) && (
                                  <div className="flex flex-wrap items-center gap-4 pt-1">
                                    {item.ctaLabel && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setFormAnswers((prev) => ({
                                            ...prev,
                                            service_required: item.title,
                                          }));
                                          const q = document.getElementById('quote-form');
                                          if (q) q.scrollIntoView({ behavior: 'smooth' });
                                          else handleNavigatePage('contact', item.title);
                                        }}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:opacity-75 cursor-pointer"
                                        style={{ color: tokens.primaryColor }}
                                      >
                                        <span>{item.ctaLabel}</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {serviceWaHref && (
                                      <a
                                        href={serviceWaHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5" />
                                        <span>WhatsApp Inquiry</span>
                                      </a>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. GALLERY / PROJECT ARCHITECTURE */}
                {section.type === 'gallery' && (
                  <div className="space-y-8">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                      <div className="max-w-2xl space-y-2">
                        {section.eyebrow && (
                          <div
                            className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                            style={{ color: tokens.accentColor }}
                          >
                            {section.eyebrow}
                          </div>
                        )}
                        <h2
                          className="text-2xl md:text-4xl font-semibold tracking-tight"
                          style={{ fontFamily: tokens.displayFont, textWrap: 'balance' }}
                        >
                          {section.heading}
                        </h2>
                        {section.subheading && (
                          <p className="text-sm" style={{ color: sectionMuted }}>
                            {section.subheading}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className={`grid ${
                        isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-12'
                      } gap-5`}
                    >
                      {(section.gallery || []).map((photo, gIdx) => (
                        <div
                          key={`${photo.url}-${gIdx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (section.gallery && section.gallery.length > 0) {
                              setLightboxState({ photos: section.gallery, index: gIdx });
                            }
                          }}
                          className={`${
                            !isCompactViewport && (gIdx === 0 || gIdx === 3)
                              ? 'md:col-span-7'
                              : !isCompactViewport
                                ? 'md:col-span-5'
                                : ''
                          } overflow-hidden border group relative cursor-zoom-in ${radiusCls}`}
                          style={{ borderColor: sectionBorder, backgroundColor: tokens.backgroundColor }}
                        >
                          <img
                            src={photo.url}
                            alt={photo.alt}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_IMAGE;
                            }}
                            className="w-full h-64 md:h-72 object-cover block transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                          <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-950/75 text-white p-1.5 rounded-md">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </div>
                          <div
                            className="px-4 py-2.5 text-xs border-t flex items-center justify-between gap-2"
                            style={{ borderColor: sectionBorder, color: sectionMuted }}
                          >
                            <span className="truncate">{photo.caption || photo.alt}</span>
                            {editable && onRequestMediaPick && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRequestMediaPick(section.id, gIdx);
                                }}
                                className="text-blue-600 font-semibold whitespace-nowrap hover:underline"
                              >
                                Replace
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. STEPS / PROCESS */}
                {section.type === 'steps' && (
                  <div className="space-y-8">
                    <div className="max-w-2xl space-y-2">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-4xl font-semibold tracking-tight"
                        style={{ fontFamily: tokens.displayFont, textWrap: 'balance' }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-sm" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}
                    </div>
                    <div
                      className={`grid ${
                        isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-4'
                      } gap-6`}
                    >
                      {(section.items || []).map((step, sIdx) => (
                        <div
                          key={`${step.title}-${sIdx}`}
                          className="pt-4 border-t space-y-2"
                          style={{ borderColor: sectionBorder }}
                        >
                          <h3
                            className="text-base font-semibold"
                            style={{ fontFamily: tokens.displayFont }}
                          >
                            {step.title}
                          </h3>
                          <p className="text-xs leading-relaxed" style={{ color: sectionMuted }}>
                            {step.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. PRICING / SERVICE PACKAGES */}
                {section.type === 'pricing' && (
                  <div className="space-y-8">
                    <div className="max-w-2xl space-y-2">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-4xl font-semibold tracking-tight"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-sm" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}
                    </div>
                    <div
                      className={`grid ${
                        isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
                      } gap-5`}
                    >
                      {(section.pricingTiers || []).map((tier, tIdx) => (
                        <div
                          key={`${tier.name}-${tIdx}`}
                          className={`p-6 border flex flex-col justify-between gap-6 ${radiusCls}`}
                          style={{
                            borderColor: tier.featured ? tokens.accentColor : sectionBorder,
                            backgroundColor: tier.featured
                              ? tokens.backgroundColor
                              : tokens.surfaceColor,
                          }}
                        >
                          <div className="space-y-3">
                            <div className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: tokens.accentColor }}>
                              {tier.audience}
                            </div>
                            <h3
                              className="text-xl font-semibold"
                              style={{ fontFamily: tokens.displayFont }}
                            >
                              {tier.name}
                            </h3>
                            <div className="flex items-baseline gap-2">
                              <span className="text-2xl font-bold tabular-nums">{tier.priceLabel}</span>
                              <span className="text-xs" style={{ color: sectionMuted }}>
                                {tier.cadence}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed" style={{ color: sectionMuted }}>
                              {tier.summary}
                            </p>
                            <ul className="space-y-2 pt-2 border-t text-xs" style={{ borderColor: sectionBorder }}>
                              {tier.limits.map((lim) => (
                                <li key={lim} className="flex items-start gap-2">
                                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: tokens.accentColor }} />
                                  <span>{lim}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleNavigatePage('contact')}
                            className="w-full h-10 text-xs font-semibold cursor-pointer"
                            style={buildButtonStyle(tokens, tier.featured ? 'primary' : 'secondary')}
                          >
                            {tier.ctaLabel}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 7. TESTIMONIALS (Verified Reviews or Honest Placeholder Slots) */}
                {section.type === 'testimonials' && (
                  <div className="space-y-8">
                    <div className="max-w-2xl space-y-2">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-4xl font-semibold tracking-tight"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-sm" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}
                    </div>
                    <div
                      className={`grid ${
                        isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                      } gap-6`}
                    >
                      {(section.testimonials || []).map((t, idxT) => (
                        <blockquote
                          key={`${t.authorName}-${idxT}`}
                          className={`p-6 md:p-7 border space-y-4 ${radiusCls} ${
                            t.isPlaceholder ? 'border-dashed' : ''
                          }`}
                          style={{
                            borderColor: sectionBorder,
                            backgroundColor: tokens.backgroundColor,
                          }}
                        >
                          <p
                            className="text-base leading-relaxed italic"
                            style={{ fontFamily: tokens.displayFont }}
                          >
                            "{t.quote}"
                          </p>
                          <footer className="text-xs">
                            <div className="font-semibold">{t.authorName}</div>
                            <div style={{ color: sectionMuted }}>{t.authorContext}</div>
                          </footer>
                        </blockquote>
                      ))}
                    </div>
                  </div>
                )}

                {/* 8. FAQ ACCORDION */}
                {section.type === 'faq' && (
                  <div className="max-w-3xl mx-auto space-y-6">
                    <div className="space-y-2 text-center">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-3xl font-semibold tracking-tight"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                    </div>
                    <div className="divide-y border-y" style={{ borderColor: sectionBorder }}>
                      {(section.faqs || []).map((faq, fIdx) => {
                        const isOpen = expandedFaq === fIdx;
                        return (
                          <div key={`${faq.question}-${fIdx}`} className="py-4">
                            <button
                              type="button"
                              onClick={() => setExpandedFaq(isOpen ? null : fIdx)}
                              className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold cursor-pointer"
                            >
                              <span>{faq.question}</span>
                              <ChevronDown
                                className={`w-4 h-4 shrink-0 transition-transform ${
                                  isOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {isOpen && (
                              <p className="mt-2.5 text-sm leading-relaxed" style={{ color: sectionMuted }}>
                                {faq.answer}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 9. ABOUT / EDITORIAL SPLIT */}
                {section.type === 'about' && (
                  <div
                    className={`grid ${
                      isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                    } gap-10 items-center`}
                  >
                    <div className={`${isCompactViewport ? '' : 'lg:col-span-6'} space-y-4`}>
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-4xl font-semibold tracking-tight leading-tight"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                      <p className="text-sm md:text-base leading-relaxed" style={{ color: sectionMuted }}>
                        {section.body}
                      </p>
                      {section.ctaLabel && (
                        <button
                          type="button"
                          onClick={() => handleNavigatePage('contact')}
                          className="inline-flex items-center gap-2 px-5 h-11 text-xs font-semibold cursor-pointer"
                          style={buildButtonStyle(tokens, 'primary')}
                        >
                          <span>{section.ctaLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {section.media && (
                      <div className={isCompactViewport ? '' : 'lg:col-span-6'}>
                        <div className={`overflow-hidden border ${radiusCls}`} style={{ borderColor: sectionBorder }}>
                          <img
                            src={section.media.url}
                            alt={section.media.alt}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_IMAGE;
                            }}
                            className="w-full h-72 md:h-96 object-cover block"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 10. SERVICE AREAS */}
                {section.type === 'service_areas' && (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-1.5 max-w-xl">
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-xl md:text-2xl font-semibold"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-xs" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium">
                      {(section.areas || footer.serviceAreas || []).map((area) => (
                        <span key={area} className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" style={{ color: tokens.accentColor }} />
                          <span>{area}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 10B. GOOGLE MAPS LOCATION & DIRECTIONS */}
                {section.type === 'location_map' && (
                  <div
                    className={`grid ${
                      isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                    } gap-8 items-stretch`}
                  >
                    <div
                      className={`${isCompactViewport ? '' : 'lg:col-span-5'} p-6 border flex flex-col justify-between gap-5 ${radiusCls}`}
                      style={{ backgroundColor: tokens.surfaceColor, borderColor: sectionBorder }}
                    >
                      <div className="space-y-3">
                        {section.eyebrow && (
                          <div
                            className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                            style={{ color: tokens.accentColor }}
                          >
                            {section.eyebrow}
                          </div>
                        )}
                        <h2
                          className="text-2xl md:text-3xl font-semibold tracking-tight leading-tight"
                          style={{ fontFamily: tokens.displayFont }}
                        >
                          {section.heading}
                        </h2>
                        {section.subheading && (
                          <p className="text-sm leading-relaxed" style={{ color: sectionMuted }}>
                            {section.subheading}
                          </p>
                        )}
                        <div className="space-y-2 pt-2 text-xs">
                          <div className="flex items-start gap-2">
                            <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: tokens.accentColor }} />
                            <span>{footer.address || section.mapQuery}</span>
                          </div>
                          {footer.businessHours && (
                            <div style={{ color: sectionMuted }}>Hours: {footer.businessHours}</div>
                          )}
                          {(section.areas || footer.serviceAreas || []).length > 0 && (
                            <div style={{ color: sectionMuted }}>
                              Service Areas: {(section.areas || footer.serviceAreas).join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            section.mapQuery || footer.address || website.name,
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold"
                          style={buildButtonStyle(tokens, 'primary')}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Open in Google Maps</span>
                        </a>
                        {cleanPhoneHref && (
                          <a
                            href={cleanPhoneHref}
                            className="inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold"
                            style={buildButtonStyle(tokens, 'secondary')}
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call Dispatch</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div
                      className={`${isCompactViewport ? '' : 'lg:col-span-7'} overflow-hidden border min-h-[300px] ${radiusCls}`}
                      style={{ borderColor: sectionBorder, backgroundColor: tokens.surfaceColor }}
                    >
                      <iframe
                        title={`${website.name} Service Location Map`}
                        src={
                          section.mapEmbedUrl ||
                          `https://maps.google.com/maps?q=${encodeURIComponent(
                            section.mapQuery || footer.address || website.name,
                          )}&z=13&output=embed`
                        }
                        className="w-full h-full min-h-[300px] md:min-h-[360px] border-0 block"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  </div>
                )}

                {/* 11. LEAD FORM & APPOINTMENT CONVERSION HUB */}
                {(section.type === 'lead_form' || section.type === 'appointment') && (
                  <div
                    className={`grid ${
                      isCompactViewport ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                    } gap-10 items-start`}
                  >
                    <div className={`${isCompactViewport ? '' : 'lg:col-span-5'} space-y-5`}>
                      {section.eyebrow && (
                        <div
                          className="text-[11px] font-semibold uppercase tracking-[0.18em]"
                          style={{ color: tokens.accentColor }}
                        >
                          {section.eyebrow}
                        </div>
                      )}
                      <h2
                        className="text-2xl md:text-4xl font-semibold tracking-tight leading-tight"
                        style={{ fontFamily: tokens.displayFont, textWrap: 'balance' }}
                      >
                        {section.heading}
                      </h2>
                      {section.subheading && (
                        <p className="text-sm leading-relaxed" style={{ color: sectionMuted }}>
                          {section.subheading}
                        </p>
                      )}

                      <div className="space-y-2.5 pt-2 text-xs">
                        {cleanPhoneHref && (
                          <a
                            href={cleanPhoneHref}
                            className="flex items-center gap-2.5 font-semibold hover:opacity-80"
                          >
                            <Phone className="w-4 h-4" style={{ color: tokens.accentColor }} />
                            <span>Direct Line: {footer.phone}</span>
                          </a>
                        )}
                        {whatsappHref && (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2.5 font-semibold hover:opacity-80"
                          >
                            <MessageCircle className="w-4 h-4" style={{ color: tokens.accentColor }} />
                            <span>Message on WhatsApp</span>
                          </a>
                        )}
                        {footer.email && (
                          <a
                            href={`mailto:${footer.email}`}
                            className="flex items-center gap-2.5 hover:opacity-80"
                          >
                            <Mail className="w-4 h-4" style={{ color: tokens.accentColor }} />
                            <span>{footer.email}</span>
                          </a>
                        )}
                      </div>

                      {section.areas && section.areas.length > 0 && (
                        <div className="pt-4 border-t text-xs" style={{ borderColor: sectionBorder }}>
                          <div className="font-semibold mb-1.5">Primary Service Areas</div>
                          <div style={{ color: sectionMuted }}>{section.areas.join(' · ')}</div>
                        </div>
                      )}
                    </div>

                    <div className={isCompactViewport ? '' : 'lg:col-span-7'}>
                      {renderLeadOrBookingCard(isContrast)}
                    </div>
                  </div>
                )}

                {/* 12. STANDALONE CTA BAND */}
                {(section.type === 'cta' || section.type === 'blog_posts') && (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-2xl">
                      <h2
                        className="text-2xl md:text-3xl font-semibold tracking-tight"
                        style={{ fontFamily: tokens.displayFont }}
                      >
                        {section.heading}
                      </h2>
                      {section.body && (
                        <p className="text-sm" style={{ color: sectionMuted }}>
                          {section.body}
                        </p>
                      )}
                    </div>
                    {section.ctaLabel && (
                      <button
                        type="button"
                        onClick={() => handleNavigatePage('contact')}
                        className="inline-flex items-center gap-2 px-6 h-12 text-xs font-semibold shrink-0 cursor-pointer"
                        style={buildButtonStyle(tokens, isContrast ? 'contrast' : 'primary')}
                      >
                        <span>{section.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* 13. BESPOKE GEMINI HTML SHOWCASE */}
                {section.type === 'custom_html' && (
                  <div className="space-y-6">
                    {(section.eyebrow || section.heading || section.subheading) && (
                      <div className="max-w-2xl space-y-2">
                        {section.eyebrow && (
                          <div
                            className="text-xs font-semibold uppercase tracking-[0.2em]"
                            style={{ color: tokens.accentColor }}
                          >
                            {section.eyebrow}
                          </div>
                        )}
                        {section.heading && (
                          <h2
                            className="text-2xl md:text-4xl font-semibold tracking-tight"
                            style={{ fontFamily: tokens.displayFont }}
                          >
                            {section.heading}
                          </h2>
                        )}
                        {section.subheading && (
                          <p className="text-sm leading-relaxed" style={{ color: sectionMuted }}>
                            {section.subheading}
                          </p>
                        )}
                      </div>
                    )}
                    <div
                      className="custom-html-showcase"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeSafeHtmlFragment(section.customHtml || ''),
                      }}
                    />
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </main>

      {/* Footer Architecture */}
      <footer
        className="border-t py-12 px-6"
        style={{
          backgroundColor:
            tokens.footerStyle === 'architectural'
              ? tokens.contrastBgColor
              : tokens.surfaceColor,
          color:
            tokens.footerStyle === 'architectural'
              ? tokens.contrastTextColor
              : tokens.textColor,
          borderColor: tokens.borderColor,
        }}
      >
        <div className="max-w-[1220px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <div
              className="inline-flex items-center gap-2.5 text-lg font-bold"
              style={{ fontFamily: tokens.displayFont }}
            >
              {renderBrandMark(28)}
              <span>{website.name}</span>
            </div>
            <p className="text-xs leading-relaxed opacity-75 max-w-sm">{footer.tagline}</p>
            <div className="text-xs space-y-1 opacity-80 pt-1">
              {footer.address && <div>{footer.address}</div>}
              {footer.phone && <div>{footer.phone}</div>}
              {footer.businessHours && <div>{footer.businessHours}</div>}
            </div>
            {(cleanPhoneHref || whatsappHref) && (
              <div className="pt-2 flex flex-wrap gap-2">
                {cleanPhoneHref && (
                  <a
                    href={cleanPhoneHref}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-current/25 rounded-md hover:opacity-80"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Us</span>
                  </a>
                )}
                {whatsappHref && (
                  <a
                    href={buildWhatsAppHref('contact')}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Chat</span>
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
            <div>
              <div className="font-semibold uppercase tracking-wider text-[11px] mb-3 opacity-70">
                Pages
              </div>
              <ul className="space-y-2">
                {pages.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigatePage(p.slug)}
                      className="hover:underline text-left opacity-85 cursor-pointer"
                    >
                      {p.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {(footer.columns || []).slice(1, 2).map((col) => (
              <div key={col.heading}>
                <div className="font-semibold uppercase tracking-wider text-[11px] mb-3 opacity-70">
                  {col.heading}
                </div>
                <ul className="space-y-2">
                  {col.links.map((lnk) => (
                    <li key={lnk.label}>
                      <button
                        type="button"
                        onClick={() => handleNavigatePage(lnk.slug)}
                        className="hover:underline text-left opacity-85 cursor-pointer"
                      >
                        {lnk.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <div>
              <div className="font-semibold uppercase tracking-wider text-[11px] mb-3 opacity-70">
                Service Area
              </div>
              <ul className="space-y-1.5 opacity-80">
                {(footer.serviceAreas || []).slice(0, 6).map((area) => (
                  <li key={area}>{area}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="max-w-[1220px] mx-auto mt-10 pt-6 border-t border-current/15 flex flex-wrap items-center justify-between gap-4 text-[11px] opacity-70">
          <span>
            &copy; {new Date().getFullYear()} {footer.copyrightText || website.name}
          </span>
          {orgSlug && (
            <a
              href={`/api/sites/public/websites/${orgSlug}/${website.slug}/sitemap.xml`}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              XML Sitemap
            </a>
          )}
        </div>
      </footer>

      {/* Floating Gemini AI Chatbot Drawer */}
      {!editable && chatbotEnabled && chatOpen && (
        <div
          className="fixed bottom-20 right-4 sm:right-5 z-50 w-[345px] sm:w-[375px] max-w-[calc(100vw-24px)] h-[470px] max-h-[calc(100vh-120px)] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl flex flex-col overflow-hidden"
        >
          <div
            className="px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: chatbotAccent }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{chatbotName}</span>
              </div>
              <div className="text-[11px] opacity-85 truncate">
                AI Concierge · Instant Answers & Booking
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!chatLeadSaved && (
                <button
                  type="button"
                  onClick={() => setChatLeadFormOpen((p) => !p)}
                  className="px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-medium cursor-pointer"
                >
                  {chatLeadFormOpen ? 'Hide' : 'Callback'}
                </button>
              )}
              <button
                type="button"
                aria-label="Close AI Chat"
                onClick={() => setChatOpen(false)}
                className="p-1 rounded-md hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {chatLeadFormOpen && !chatLeadSaved && (
            <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-1.5 shrink-0">
              <div className="text-[11px] font-semibold text-slate-700">
                Save your contact details into {website.name} CRM
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={chatVisitorName}
                  onChange={(e) => setChatVisitorName(e.target.value)}
                  className="h-8 px-2 rounded border border-slate-300 bg-white text-xs"
                />
                <input
                  type="tel"
                  placeholder="Phone / WhatsApp"
                  value={chatVisitorPhone}
                  onChange={(e) => setChatVisitorPhone(e.target.value)}
                  className="h-8 px-2 rounded border border-slate-300 bg-white text-xs"
                />
              </div>
              <input
                type="email"
                placeholder="Email Address (optional)"
                value={chatVisitorEmail}
                onChange={(e) => setChatVisitorEmail(e.target.value)}
                className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs"
              />
              <button
                type="button"
                disabled={!chatVisitorName.trim() || (!chatVisitorPhone.trim() && !chatVisitorEmail.trim())}
                onClick={() =>
                  void handleSendWebsiteChat(
                    `Please save my inquiry for ${website.name}. Name: ${chatVisitorName.trim()}, Phone: ${chatVisitorPhone.trim()}, Email: ${chatVisitorEmail.trim()}.`,
                  )
                }
                className="w-full h-8 rounded text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: chatbotAccent }}
              >
                Send Details Now
              </button>
            </div>
          )}

          {chatLeadSaved && (
            <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-[11px] font-medium">
              Contact saved to CRM — our team will follow up promptly.
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50/50">
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'text-white'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-2xs'
                  }`}
                  style={msg.role === 'user' ? { backgroundColor: chatbotAccent } : undefined}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {chatSending && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-500 inline-flex items-center gap-1.5">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
          </div>

          {chatMessages.length <= 2 && chatbotQuickQuestions.length > 0 && (
            <div className="px-3 py-2 border-t border-slate-100 bg-white flex flex-wrap gap-1.5 shrink-0">
              {chatbotQuickQuestions.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSendWebsiteChat(q)}
                  className="text-[11px] px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-left cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendWebsiteChat(chatInput);
            }}
            className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-1.5 shrink-0"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about services, pricing, or booking..."
              className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || chatSending}
              aria-label="Send message"
              className="h-9 w-9 rounded-lg text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: chatbotAccent }}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating WhatsApp, Gemini AI Chatbot & Back-to-Top Action Dock */}
      {(whatsappHref || showBackToTop || !editable) && (
        <div
          className={
            editable
              ? 'sticky bottom-4 z-30 flex items-center justify-end gap-2.5 px-5 pb-4 pointer-events-none'
              : 'fixed bottom-5 right-5 z-40 flex items-center gap-2.5 pointer-events-none'
          }
        >
          {(showBackToTop || editable) && (
            <button
              type="button"
              onClick={handleScrollTop}
              aria-label="Back to top"
              title="Back to top"
              className="pointer-events-auto inline-flex items-center justify-center w-10 h-10 rounded-xl shadow-lg border transition-transform hover:scale-105 cursor-pointer"
              style={{
                backgroundColor: tokens.primaryColor,
                color: '#FFFFFF',
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              aria-label="Chat on WhatsApp"
              className="pointer-events-auto inline-flex items-center gap-2 px-4 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xl transition-transform hover:scale-105"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
          )}
          {!editable && chatbotEnabled && (
            <button
              type="button"
              onClick={() => setChatOpen((prev) => !prev)}
              aria-label="Toggle Gemini Website Chatbot"
              className="pointer-events-auto inline-flex items-center gap-2 px-4 h-11 rounded-xl text-white text-xs font-semibold shadow-xl transition-transform hover:scale-105 cursor-pointer"
              style={{ backgroundColor: chatbotAccent }}
            >
              <Bot className="w-4 h-4" />
              <span>{chatOpen ? 'Close AI Chat' : 'AI Chat'}</span>
            </button>
          )}
        </div>
      )}

      {/* Luxury Property Detail & Viewing Modal */}
      {selectedPropertyModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedPropertyModal(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-900 border border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl my-auto text-slate-100 flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/90 backdrop-blur-xs shrink-0">
              <div className="flex items-center gap-2">
                <span
                  className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded text-white"
                  style={{
                    backgroundColor:
                      selectedPropertyModal.status === 'For Sale'
                        ? tokens.accentColor
                        : '#0F172A',
                  }}
                >
                  {selectedPropertyModal.status}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  REF #{selectedPropertyModal.id.toUpperCase()}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => toggleSaveProperty(selectedPropertyModal.id, e)}
                  className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 transition-colors flex items-center gap-1.5 text-xs"
                  title={savedPropertyIds.includes(selectedPropertyModal.id) ? 'Remove saved' : 'Save property'}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      savedPropertyIds.includes(selectedPropertyModal.id)
                        ? 'fill-rose-500 text-rose-500'
                        : 'text-slate-300'
                    }`}
                  />
                  <span className="hidden sm:inline">
                    {savedPropertyIds.includes(selectedPropertyModal.id) ? 'Saved' : 'Save'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPropertyModal(null)}
                  aria-label="Close modal"
                  className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto p-5 sm:p-7 space-y-6">
              {/* Gallery Carousel */}
              <div className="space-y-3">
                <div className="relative aspect-[16/9] max-h-[380px] w-full bg-black rounded-xl overflow-hidden border border-slate-800">
                  <img
                    src={
                      selectedPropertyModal.imageGallery?.[propModalGalleryIdx] ||
                      selectedPropertyModal.imageUrl
                    }
                    alt={selectedPropertyModal.name}
                    decoding="async"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_IMAGE;
                    }}
                  />
                  {/* Gallery Navigation Arrows */}
                  {selectedPropertyModal.imageGallery && selectedPropertyModal.imageGallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous image"
                        onClick={() =>
                          setPropertyModalGalleryIdx(
                            (prev) =>
                              (prev - 1 + selectedPropertyModal.imageGallery!.length) %
                              selectedPropertyModal.imageGallery!.length,
                          )
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white transition-colors"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next image"
                        onClick={() =>
                          setPropertyModalGalleryIdx(
                            (prev) => (prev + 1) % selectedPropertyModal.imageGallery!.length,
                          )
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/85 text-white transition-colors"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Thumbnail Strip */}
                {selectedPropertyModal.imageGallery && selectedPropertyModal.imageGallery.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {selectedPropertyModal.imageGallery.map((imgUrl, thumbIdx) => (
                      <button
                        key={thumbIdx}
                        type="button"
                        onClick={() => setPropertyModalGalleryIdx(thumbIdx)}
                        className={`relative w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                          propModalGalleryIdx === thumbIdx
                            ? 'border-amber-400 opacity-100 ring-1 ring-amber-400'
                            : 'border-slate-800 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_IMAGE;
                          }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Title, Location & Price Heading */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-800 pb-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs text-amber-400 font-medium">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{selectedPropertyModal.location}</span>
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                    style={{ fontFamily: tokens.displayFont }}
                  >
                    {selectedPropertyModal.name}
                  </h2>
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <span>{selectedPropertyModal.propertyType}</span>
                    <span>·</span>
                    <span>Mombasa Prime Coastal Portfolio</span>
                  </div>
                </div>

                <div className="text-left md:text-right">
                  <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                    Listing Price
                  </div>
                  <div
                    className="text-2xl sm:text-3xl font-bold tracking-tight text-amber-400"
                    style={{ fontFamily: tokens.displayFont }}
                  >
                    {selectedPropertyModal.priceFormatted}
                  </div>
                </div>
              </div>

              {/* Key Specifications Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <BedDouble className="w-3.5 h-3.5 text-amber-400" />
                    <span>Bedrooms</span>
                  </div>
                  <div className="text-lg font-bold text-white">{selectedPropertyModal.bedrooms} Bedrooms</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Bath className="w-3.5 h-3.5 text-amber-400" />
                    <span>Bathrooms</span>
                  </div>
                  <div className="text-lg font-bold text-white">{selectedPropertyModal.bathrooms} Baths</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-400" />
                    <span>Total Area</span>
                  </div>
                  <div className="text-lg font-bold text-white">
                    {selectedPropertyModal.sqft ? `${selectedPropertyModal.sqft.toLocaleString()} sqft` : 'Custom Plot'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ownership / Title</span>
                  </div>
                  <div className="text-lg font-bold text-white">Clean Title Deed</div>
                </div>
              </div>

              {/* Narrative Description */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Property Overview
                </h4>
                <p className="text-sm leading-relaxed text-slate-300">
                  {selectedPropertyModal.description}
                </p>
              </div>

              {/* Features & Amenities */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Amenities & Highlights
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(selectedPropertyModal.features || []).map((feat, fIdx) => (
                    <div
                      key={fIdx}
                      className="flex items-center gap-2 text-xs text-slate-200 p-2.5 rounded-lg bg-slate-800/40 border border-slate-800"
                    >
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lead Generation & Viewing Request Form */}
              <div className="p-5 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      Schedule a Private Viewing or Inquire
                    </h3>
                    <p className="text-xs text-slate-400">
                      Direct inquiry for {selectedPropertyModal.name}. Our luxury advisor will confirm viewing slots.
                    </p>
                  </div>
                  {footer.whatsappNumber && (
                    <a
                      href={buildPropertyWhatsAppHref(selectedPropertyModal)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg text-white transition-opacity hover:opacity-90 shrink-0 shadow"
                      style={{ backgroundColor: '#25D366' }}
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp Agent</span>
                    </a>
                  )}
                </div>

                {propModalInquirySent ? (
                  <div className="p-4 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-center space-y-2">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 text-white mx-auto flex items-center justify-center">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-semibold text-emerald-200">
                      Viewing Request Successfully Received!
                    </div>
                    <p className="text-xs text-emerald-300/80">
                      Thank you for your interest in {selectedPropertyModal.name}. A senior property consultant from {website.name} will reach out to you shortly.
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setPropModalError('');
                      const cleanName = propModalForm.name.trim();
                      const cleanPhone = propModalForm.phone.trim();
                      if (cleanName.length < 2) {
                        setPropModalError('Please enter your full name.');
                        return;
                      }
                      if (cleanPhone.replace(/[^\d]/g, '').length < 7) {
                        setPropModalError('Please enter a valid phone number.');
                        return;
                      }
                      if (
                        propModalForm.email.trim() &&
                        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(propModalForm.email.trim())
                      ) {
                        setPropModalError('Please enter a valid email address.');
                        return;
                      }

                      if (attachedForm?.id) {
                        setPropModalSubmitting(true);
                        try {
                          const res = await fetch(
                            `/api/sites/public/forms/${attachedForm.id}/submit`,
                            {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                answers: {
                                  full_name: cleanName,
                                  phone: cleanPhone,
                                  email: propModalForm.email.trim(),
                                  preferred_date: propModalForm.preferredDate,
                                  service_required: `${propModalForm.inquiryType} — ${selectedPropertyModal.name}`,
                                  problem_description: `Property: ${selectedPropertyModal.name} (${selectedPropertyModal.location}, ${selectedPropertyModal.priceFormatted})\n${propModalForm.notes}`.trim(),
                                },
                                sourceSlug: `${website.slug}/${activePage.slug}/property-${selectedPropertyModal.id}`,
                              }),
                            },
                          );
                          const json = (await res.json()) as { error?: string };
                          if (!res.ok) throw new Error(json.error || 'Could not submit inquiry.');
                        } catch (err) {
                          setPropModalError(
                            err instanceof Error ? err.message : 'Could not submit inquiry.',
                          );
                          setPropModalSubmitting(false);
                          return;
                        } finally {
                          setPropModalSubmitting(false);
                        }
                      }
                      setPropModalInquirySent(true);
                    }}
                    className="space-y-3"
                  >
                    {propModalError && (
                      <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                        {propModalError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Your Full Name *"
                        value={propModalForm.name}
                        onChange={(e) => setPropModalForm((p) => ({ ...p, name: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <input
                        type="tel"
                        required
                        placeholder="Phone Number (e.g. +254...) *"
                        value={propModalForm.phone}
                        onChange={(e) => setPropModalForm((p) => ({ ...p, phone: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <input
                        type="email"
                        placeholder="Email Address"
                        value={propModalForm.email}
                        onChange={(e) => setPropModalForm((p) => ({ ...p, email: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={propModalForm.inquiryType}
                        onChange={(e) => setPropModalForm((p) => ({ ...p, inquiryType: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="Schedule Private Viewing">Schedule Private Viewing</option>
                        <option value="Buyer Offer / Price Negotiation">Buyer Offer / Price Negotiation</option>
                        <option value="Request Title Deed / Floor Plans">Request Title Deed / Floor Plans</option>
                        <option value="Rental Application">Rental Application</option>
                        <option value="Sell Similar Property">Sell Similar Property</option>
                      </select>

                      <input
                        type="date"
                        value={propModalForm.preferredDate}
                        onChange={(e) => setPropModalForm((p) => ({ ...p, preferredDate: e.target.value }))}
                        className="px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Additional notes, specific questions, or convenient time..."
                      value={propModalForm.notes}
                      onChange={(e) => setPropModalForm((p) => ({ ...p, notes: e.target.value }))}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />

                    <div className="flex items-center justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedPropertyModal(null)}
                        className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={propModalSubmitting}
                        className="px-5 py-2 text-xs font-semibold rounded-lg text-white shadow transition-opacity hover:opacity-95 disabled:opacity-60"
                        style={{ backgroundColor: tokens.accentColor }}
                      >
                        {propModalSubmitting ? 'Submitting...' : 'Submit Viewing Request'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Gallery Lightbox Modal */}
      {lightboxState && lightboxState.photos[lightboxState.index] && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxState(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 text-xs text-slate-200">
              <span>
                {lightboxState.index + 1} / {lightboxState.photos.length} ·{' '}
                {lightboxState.photos[lightboxState.index].caption ||
                  lightboxState.photos[lightboxState.index].alt}
              </span>
              <button
                type="button"
                onClick={() => setLightboxState(null)}
                aria-label="Close gallery"
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative bg-black flex items-center justify-center">
              <img
                src={lightboxState.photos[lightboxState.index].url}
                alt={lightboxState.photos[lightboxState.index].alt}
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_IMAGE;
                }}
                className="max-h-[75vh] w-full object-contain"
              />
              {lightboxState.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                            }
                          : null,
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-slate-950/75 text-white hover:bg-slate-900"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev ? { ...prev, index: (prev.index + 1) % prev.photos.length } : null,
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-slate-950/75 text-white hover:bg-slate-900"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
