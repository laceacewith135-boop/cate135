import { Bot, CheckCircle2, ChevronDown, ChevronUp, Clock, Globe, MessageSquare, Send, Sparkles, X, ShieldCheck, RefreshCw, ExternalLink } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';

interface PlanStep {
  id: string;
  title: string;
  toolName: string;
  status: 'pending' | 'running' | 'completed' | 'awaiting_approval' | 'failed' | 'rejected' | 'skipped';
  summary?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoning?: string;
  planJson?: PlanStep[];
  status?: string;
  createdAt: string;
}

interface ToolExecution {
  id: number;
  toolName: string;
  approvalStatus: string;
  approvalSummary: string;
  resultJson?: {
    summary?: string;
    navigationTarget?: { section: string; label: string; url?: string } | null;
  };
}

export function GeminiEmployeeWidget({ currentUserEmail = 'laceacewith135@gmail.com', onNavigate }: { currentUserEmail?: string; onNavigate?: (section: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      content: `Hello! I am your signed-in Gemini AI Employee (${currentUserEmail}). I have full access to manage your LocalGrowth OS pipelines, CRM leads, Google Business Profile, calendar scheduling, and multi-page website studio. How can I help you scale today?`,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputVal, setInputVal] = useState('');
  const [loading, setLoading] = useState(false);
  const [activePlan, setActivePlan] = useState<PlanStep[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ToolExecution[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages]);

  const fetchPendingApprovals = async () => {
    try {
      const res = await apiRequest<{ approvals: ToolExecution[] }>('/api/ai/approvals/pending');
      setPendingApprovals(res.approvals || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchPendingApprovals();
    }
  }, [isOpen]);

  const handleSend = async (e?: FormEvent, textOverride?: string) => {
    if (e) e.preventDefault();
    const promptText = (textOverride !== undefined ? textOverride : inputVal).trim();
    if (!promptText || loading) return;

    setInputVal('');
    const userMsgId = `user-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: promptText,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await apiRequest<{
        answer?: string;
        content?: string;
        reasoning?: string;
        plan?: PlanStep[];
        planSteps?: PlanStep[];
        conversationId?: number;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: promptText,
          model: 'gemini-4-hydrogen',
        }),
      });

      const assistantMsg: ChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: res.content || res.answer || 'I am ready to assist with your workspace tasks.',
        reasoning: res.reasoning || '',
        planJson: res.planSteps || res.plan || [],
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (res.plan) {
        setActivePlan(res.plan);
      }
      fetchPendingApprovals();
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `Error communicating with Gemini: ${err instanceof Error ? err.message : 'Unknown error'}`,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async (executionId: number, approve: boolean) => {
    try {
      await apiRequest(`/api/ai/approvals/${executionId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      fetchPendingApprovals();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <aside aria-label="Gemini AI Employee" className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="group flex items-center gap-3 px-4 py-3 bg-slate-900 text-white rounded-full shadow-2xl hover:bg-slate-800 transition-all border border-slate-700/50"
        >
          <div className="relative flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400">
            <Sparkles className="w-4 h-4 animate-pulse" />
          </div>
          <div className="text-left">
            <div className="text-xs font-semibold tracking-tight flex items-center gap-1.5">
              Gemini AI Employee
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            </div>
            <div className="text-[10px] text-slate-400 truncate max-w-[160px]">Signed in as {currentUserEmail}</div>
          </div>
        </button>
      ) : (
        <div className="w-[380px] sm:w-[420px] h-[580px] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold flex items-center gap-1.5">
                  Gemini AI Employee
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">Gemini 4</span>
                </h3>
                <p className="text-[10px] text-slate-400 truncate max-w-[220px]">{currentUserEmail}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setMessages([
                    {
                      id: 'welcome-1',
                      role: 'assistant',
                      content: `Conversation reset. Ready for your next agency directive, ${currentUserEmail}.`,
                      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    },
                  ]);
                  setActivePlan([]);
                }}
                title="Reset Conversation"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Pending approvals banner if any */}
          {pendingApprovals.length > 0 && (
            <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 flex items-center justify-between text-xs text-amber-900">
              <span className="font-medium truncate max-w-[240px]">
                {pendingApprovals.length} action{pendingApprovals.length > 1 ? 's' : ''} awaiting approval
              </span>
              <button
                onClick={() => onNavigate?.('ai-assistant')}
                className="text-[11px] font-semibold text-amber-800 underline hover:text-amber-950"
              >
                Review
              </button>
            </div>
          )}

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white rounded-br-xs'
                      : 'bg-white text-slate-800 border border-slate-200/80 shadow-xs rounded-bl-xs'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
                <span className="text-[10px] text-slate-400 mt-1 px-1">{m.createdAt}</span>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500 bg-white border border-slate-200 px-3 py-2 rounded-xl w-fit shadow-xs">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500 animate-spin" />
                <span>Gemini is analyzing & executing tasks...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => handleSend(undefined, 'Build a multi-page website for Summit Roofing & Restoration in Denver, CO with navy blue and orange branding.')}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap transition-colors"
            >
              Build Multi-Page Website
            </button>
            <button
              onClick={() => handleSend(undefined, 'Show uncontacted CRM leads and summarize pipeline.')}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap transition-colors"
            >
              Check Pipeline
            </button>
            <button
              onClick={() => handleSend(undefined, 'Show available appointment times for tomorrow.')}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg whitespace-nowrap transition-colors"
            >
              Calendar Slots
            </button>
          </div>

          {/* Input Form */}
          <form onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Ask Gemini AI Employee..."
              className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <button
              type="submit"
              disabled={loading || !inputVal.trim()}
              className="p-2 bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
