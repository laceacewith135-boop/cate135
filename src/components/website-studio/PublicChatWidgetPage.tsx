import { MessageCircle, RefreshCw, Send, Sparkles, UserCheck } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { WebsiteChatbotConfig } from '../../types/website-studio';

interface PublicChatConfigPayload {
  websiteName: string;
  industry: string;
  orgSlug: string;
  siteSlug: string;
  phone: string;
  whatsappNumber: string;
  chatbotConfig: WebsiteChatbotConfig;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function PublicChatWidgetPage({
  orgSlug,
  siteSlug,
}: {
  orgSlug: string;
  siteSlug: string;
}) {
  const [config, setConfig] = useState<PublicChatConfigPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [showContactCard, setShowContactCard] = useState(false);
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [leadCaptured, setLeadCaptured] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(
          `/api/sites/public/websites/${encodeURIComponent(orgSlug)}/${encodeURIComponent(siteSlug)}/chat-config`,
        );
        const json = (await res.json()) as PublicChatConfigPayload & { error?: string };
        if (!res.ok) throw new Error(json.error || 'Chat widget unavailable.');
        if (!active) return;
        setConfig(json);
        setMessages([
          {
            role: 'assistant',
            text:
              json.chatbotConfig?.greeting ||
              `Hi! Welcome to ${json.websiteName}. How can I assist you today?`,
          },
        ]);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load chat widget.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [orgSlug, siteSlug]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function sendChatMessage(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    const nextHistory = [...messages, { role: 'user' as const, text: clean }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await fetch(
        `/api/sites/public/websites/${encodeURIComponent(orgSlug)}/${encodeURIComponent(siteSlug)}/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: messages.slice(-8),
            ...(visitorName.trim() ? { visitorName: visitorName.trim() } : {}),
            ...(visitorPhone.trim() ? { visitorPhone: visitorPhone.trim() } : {}),
            ...(visitorEmail.trim() ? { visitorEmail: visitorEmail.trim() } : {}),
          }),
        },
      );
      const json = (await res.json()) as {
        reply?: string;
        leadCaptured?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Could not process message.');
      if (json.leadCaptured) {
        setLeadCaptured(true);
        setShowContactCard(false);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            json.reply ||
            'Thank you! Share your name and phone or email if you would like a callback.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Temporary connection issue. Please try again.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendChatMessage(input);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-500">
        Connecting to assistant...
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 text-center">
        <div className="max-w-sm bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="text-sm font-semibold text-slate-900">Chat Unavailable</div>
          <p className="text-xs text-slate-500">{error || 'This chat assistant is paused.'}</p>
        </div>
      </div>
    );
  }

  const accent = config.chatbotConfig?.accentColor || '#0F172A';
  const botName = config.chatbotConfig?.botName || `${config.websiteName} Concierge`;
  const quickQuestions = config.chatbotConfig?.quickQuestions || [];
  const whatsappClean = (config.whatsappNumber || '').replace(/[^\d]/g, '');

  return (
    <div className="h-screen flex flex-col bg-white text-slate-900">
      <div
        className="px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: accent }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold truncate">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{botName}</span>
          </div>
          <div className="text-[11px] opacity-85 truncate">
            {config.websiteName} · {config.industry}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!leadCaptured && config.chatbotConfig?.collectLeads !== false && (
            <button
              type="button"
              onClick={() => setShowContactCard((p) => !p)}
              className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-medium cursor-pointer"
            >
              {showContactCard ? 'Hide Form' : 'Request Callback'}
            </button>
          )}
          {whatsappClean && (
            <a
              href={`https://wa.me/${whatsappClean}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-[11px] font-semibold"
            >
              <MessageCircle className="w-3 h-3" />
              <span>WhatsApp</span>
            </a>
          )}
        </div>
      </div>

      {showContactCard && !leadCaptured && (
        <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 shrink-0">
          <div className="text-[11px] font-semibold text-slate-700">
            Leave your details for priority follow-up
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              placeholder="Your Name"
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
            />
            <input
              type="tel"
              placeholder="Phone / WhatsApp"
              value={visitorPhone}
              onChange={(e) => setVisitorPhone(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
            />
          </div>
          <input
            type="email"
            placeholder="Email Address (optional)"
            value={visitorEmail}
            onChange={(e) => setVisitorEmail(e.target.value)}
            className="w-full h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
          />
          <button
            type="button"
            disabled={!visitorName.trim() || (!visitorPhone.trim() && !visitorEmail.trim())}
            onClick={() =>
              void sendChatMessage(
                `Please save my inquiry for ${config.websiteName}. Name: ${visitorName.trim()}, Phone: ${visitorPhone.trim()}, Email: ${visitorEmail.trim()}.`,
              )
            }
            className="w-full h-8 rounded-md text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: accent }}
          >
            Send My Details to {config.websiteName}
          </button>
        </div>
      )}

      {leadCaptured && (
        <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-[11px] font-medium flex items-center gap-1.5 shrink-0">
          <UserCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Details saved to {config.websiteName} CRM. Expect a prompt reply!</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/50">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[84%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'text-white'
                  : 'bg-white border border-slate-200 text-slate-800 shadow-2xs'
              }`}
              style={m.role === 'user' ? { backgroundColor: accent } : undefined}
            >
              {m.text}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-500 inline-flex items-center gap-1.5">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Typing...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {messages.length <= 2 && quickQuestions.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-100 bg-white flex flex-wrap gap-1.5 shrink-0">
          {quickQuestions.slice(0, 3).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendChatMessage(q)}
              className="text-[11px] px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-left cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          aria-label="Send chat message"
          className="h-9 w-9 rounded-lg text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: accent }}
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
