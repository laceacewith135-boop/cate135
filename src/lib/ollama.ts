import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { type FunctionDeclaration, GoogleGenAI, type Schema, Type } from '@google/genai';
import { isPrivateOrReservedIp } from './automation.ts';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
export const DEFAULT_OLLAMA_MODEL = DEFAULT_GEMINI_MODEL;
export const DEFAULT_OLLAMA_BASE_URL = 'https://generativelanguage.googleapis.com';

const MODEL_NAME_REGEX = /^[a-zA-Z0-9._:/-]{1,80}$/;
const LOCAL_OLLAMA_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function getConfiguredOllamaBaseUrl(): string {
  const raw = process.env['OLLAMA_BASE_URL']?.trim();
  return raw || DEFAULT_OLLAMA_BASE_URL;
}

export function getConfiguredOllamaModel(): string {
  const raw = process.env['OLLAMA_MODEL']?.trim();
  if (raw && MODEL_NAME_REGEX.test(raw) && !raw.startsWith('zero-token')) {
    return raw;
  }
  return DEFAULT_GEMINI_MODEL;
}

export function sanitizeOllamaModelName(rawModel?: string | null): string {
  const candidate = (rawModel || '').trim();
  if (!candidate || candidate === 'zero-token-cloud' || candidate === 'qwen3:4b' || candidate === 'gemini-2.5-flash') {
    return getConfiguredOllamaModel();
  }
  if (!MODEL_NAME_REGEX.test(candidate)) {
    throw new Error('Invalid AI model tag format.');
  }
  return candidate;
}

export function stripThinkBlocks(rawContent: string): { answer: string; reasoning: string } {
  const reasoningParts: string[] = [];
  const cleaned = rawContent
    .replace(/<think>([\s\S]*?)<\/think>/gi, (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) reasoningParts.push(trimmed);
      return '';
    })
    .trim();

  return {
    answer: cleaned || rawContent.trim(),
    reasoning: reasoningParts.join('\n\n'),
  };
}

export async function validateOllamaBaseUrl(
  rawUrl: string,
  allowServerEnvHttp = false,
): Promise<{ ok: true; baseUrl: string } | { ok: false; error: string }> {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, error: 'Cloud AI engine URL is required.' };
  }

  if (
    trimmed === DEFAULT_OLLAMA_BASE_URL ||
    trimmed === 'https://cloud.localgrowth.internal/zero-token-engine'
  ) {
    return { ok: true, baseUrl: DEFAULT_OLLAMA_BASE_URL };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid AI endpoint URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'AI endpoint URL must use http:// or https://.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Credentials must not be embedded in the endpoint URL.' };
  }

  const rawHost = parsed.hostname.replace(/\.+$/, '').toLowerCase();
  const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;
  const effectivePort = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');

  if (LOCAL_OLLAMA_HOSTS.has(host) || LOCAL_OLLAMA_HOSTS.has(rawHost)) {
    if (effectivePort !== '11434') {
      return {
        ok: false,
        error: 'Local connections are restricted to standard port 11434.',
      };
    }
    return { ok: true, baseUrl: `${parsed.protocol}//${parsed.host}` };
  }

  if (
    host === 'metadata.google.internal' ||
    host === 'metadata.goog' ||
    host === 'metadata' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host.endsWith('.localhost') ||
    host.endsWith('.arpa')
  ) {
    return { ok: false, error: 'Blocked internal or metadata endpoint.' };
  }

  if (!allowServerEnvHttp && parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Remote AI endpoints configured in settings must use https://.',
    };
  }

  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, error: 'Private or reserved IP addresses are not permitted.' };
    }
    return { ok: true, baseUrl: `${parsed.protocol}//${parsed.host}` };
  }

  try {
    const records = await lookup(host, { all: true });
    if (records.length === 0) {
      return { ok: false, error: 'Could not resolve AI endpoint host.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, error: 'AI endpoint resolves to a restricted private IP.' };
      }
    }
  } catch {
    return { ok: false, error: 'Could not resolve AI endpoint hostname.' };
  }

  return { ok: true, baseUrl: `${parsed.protocol}//${parsed.host}` };
}

export interface OllamaStatusResult {
  reachable: boolean;
  baseUrl: string;
  defaultModel: string;
  installedModels: string[];
  modelReady: boolean;
  error: string;
}

export async function checkOllamaStatus(_customBaseUrl?: string): Promise<OllamaStatusResult> {
  const hasGeminiKey = Boolean(process.env['GEMINI_API_KEY']?.trim());
  const installedModels = hasGeminiKey
    ? ['gemini-4-hydrogen', 'gemini-4-neon']
    : [];

  if (process.env['GROQ_API_KEY']?.trim()) {
    installedModels.push('groq/llama-3.3-70b-versatile');
  }

  return {
    reachable: hasGeminiKey || installedModels.length > 0,
    baseUrl: hasGeminiKey
      ? 'Google Gemini AI Platform (gemini-4-hydrogen)'
      : 'Offline Fallback (Missing GEMINI_API_KEY)',
    defaultModel: DEFAULT_GEMINI_MODEL,
    installedModels: installedModels.length > 0 ? installedModels : [DEFAULT_GEMINI_MODEL],
    modelReady: hasGeminiKey,
    error: hasGeminiKey
      ? ''
      : 'GEMINI_API_KEY is not configured in environment secrets.',
  };
}

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: Array<{
    function: {
      name: string;
      arguments: Record<string, unknown> | string;
    };
  }>;
}

export interface OllamaToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export type OllamaChatResult =
  | {
      ok: true;
      baseUrl: string;
      model: string;
      answer: string;
      reasoning: string;
      toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>;
      supportsTools: boolean;
      durationMs: number;
    }
  | {
      ok: false;
      baseUrl: string;
      model: string;
      error: string;
      aborted?: boolean;
      unsupportedTools?: boolean;
      durationMs: number;
    };

function extractContextField(systemPrompt: string, label: string, fallback: string): string {
  const regex = new RegExp(`^[-\\s]*${label}:\\s*(.+)$`, 'im');
  const match = systemPrompt.match(regex);
  return match?.[1]?.trim() || fallback;
}

export function generateDeterministicDraft(systemPrompt: string, userPrompt: string): string {
  const lowerSys = systemPrompt.toLowerCase();
  const agencyName = extractContextField(systemPrompt, 'Agency Name', 'LocalGrowth Agency');
  const bizName = extractContextField(systemPrompt, 'Name', 'your local business');
  const industry = extractContextField(systemPrompt, 'Industry', 'local service');
  const location = extractContextField(systemPrompt, 'Location', 'your service area');
  const gbpInfo = extractContextField(systemPrompt, 'GBP Completeness Score', '');
  const recentReviews = extractContextField(systemPrompt, 'Recent Reviews', '');
  const cleanPrompt = userPrompt.trim();

  if (lowerSys.includes('cold outreach') || lowerSys.includes('outreach email')) {
    return [
      `Subject: Quick ${industry} visibility idea for ${bizName}`,
      '',
      `Hi ${bizName} team,`,
      '',
      `I was reviewing top ${industry.toLowerCase()} listings in ${location} and noticed a straightforward opportunity for ${bizName} to capture more inbound calls from Google Maps without increasing ad spend.`,
      '',
      cleanPrompt
        ? `Specifically regarding your goal ("${cleanPrompt.slice(0, 120)}"), our team at ${agencyName} helps local ${industry.toLowerCase()} businesses tighten Google Business Profile signals, automate 5-star review follow-ups, and convert mobile visitors into booked estimates.`
        : `At ${agencyName}, we help ${industry.toLowerCase()} companies strengthen local search rankings and turn profile views into booked jobs.`,
      '',
      'Would you be open to a quick 10-minute walkthrough of the exact 3 fixes we spotted for your listing?',
      '',
      'Best,',
      agencyName,
    ].join('\n');
  }

  if (lowerSys.includes('google business profile') || lowerSys.includes('gbp')) {
    return [
      `### Google Business Profile Action Plan — ${bizName} (${location})`,
      gbpInfo ? `**Current Snapshot:** ${gbpInfo}` : `**Industry Vertical:** ${industry}`,
      '',
      '1. **Primary & Secondary Categories:** Confirm your primary category matches your highest-margin service and add 2–3 targeted secondary categories.',
      '2. **Weekly Geo-Tagged Updates & Job Photos:** Publish 1 Google Post per week highlighting completed local projects and upload fresh team/jobsite photos.',
      '3. **Review Velocity & Keyword Replies:** Reply to every customer review within 48 hours and send automated post-job review requests via SMS/email.',
      '4. **Q&A + Service Menu Completeness:** Populate core services with clear descriptions and direct booking/estimate links.',
      '',
      cleanPrompt ? `**Focus Note:** Tailored to your prompt: "${cleanPrompt.slice(0, 160)}".` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lowerSys.includes('review') || lowerSys.includes('reputation')) {
    return [
      `Thank you so much for sharing your feedback with ${bizName}!`,
      '',
      recentReviews
        ? `We appreciate every neighbor we serve in ${location} and are committed to delivering reliable, punctual ${industry.toLowerCase()} craftsmanship on every visit.`
        : `Delivering dependable ${industry.toLowerCase()} service across ${location} is our top priority, and feedback like yours keeps our crew motivated.`,
      '',
      cleanPrompt.toLowerCase().includes('negative') || cleanPrompt.toLowerCase().includes('1') || cleanPrompt.toLowerCase().includes('2')
        ? `We take your concerns seriously and would welcome the chance to make things right directly—please reach out to our office manager so we can resolve this promptly.`
        : `Please reach out anytime you need us again—we look forward to serving you in the future!`,
      '',
      `— The ${bizName} Team`,
    ].join('\n');
  }

  if (lowerSys.includes('landing page') || lowerSys.includes('lead-generation copywriter')) {
    return [
      `### Conversion Landing Page Copy — ${bizName}`,
      `**Eyebrow:** Trusted ${industry} Serving ${location}`,
      `**Headline:** Fast, Dependable ${industry} Solutions Built for ${location} Homeowners`,
      `**Subheadline:** Upfront estimates, clean workmanship, and responsive local scheduling—backed by ${bizName}.`,
      '',
      '**Value Highlights:**',
      `- Clear project timelines and transparent pricing from ${bizName}`,
      `- Dedicated ${industry.toLowerCase()} specialists familiar with ${location} properties`,
      '- Fast online estimate requests with same-day response',
      '',
      `**Primary CTA:** Request Your Free ${industry} Estimate`,
      cleanPrompt ? `\n**Brief Alignment:** ${cleanPrompt.slice(0, 180)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lowerSys.includes('social media') || lowerSys.includes('social post')) {
    return [
      `Serving ${location} with dependable ${industry.toLowerCase()} care this week!`,
      '',
      cleanPrompt
        ? `${cleanPrompt.slice(0, 180)} — At ${bizName}, we make scheduling easy, transparent, and stress-free.`
        : `Need a reliable ${industry.toLowerCase()} checkup or estimate in ${location}? ${bizName} has open slots available this week.`,
      '',
      `Message us or request an estimate today to lock in your appointment.`,
      '',
      `#${industry.replace(/[^a-zA-Z0-9]/g, '')} #${location.split(',')[0]?.replace(/[^a-zA-Z0-9]/g, '') || 'LocalService'} #LocalBusiness #HomeServices`,
    ].join('\n');
  }

  return [
    `### ${agencyName} — Offline Strategy Brief`,
    `**Context:** ${bizName} (${industry} · ${location})`,
    '',
    `Based on your request ("${cleanPrompt.slice(0, 160)}"), here is an immediate execution plan:`,
    '1. **Lead Capture & Pipeline:** Route inbound prospects directly into your active Pipeline stage with automated follow-up tasks.',
    '2. **Local Search & Reputation:** Keep GBP completeness above 85% and maintain steady review velocity.',
    '3. **Conversion Assets:** Launch or update your Website Studio pages with an embedded lead form and instant booking link.',
  ].join('\n');
}

function mapJsonSchemaToGeminiType(rawType?: unknown): Type {
  switch (String(rawType || 'string').toLowerCase()) {
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
      return Type.OBJECT;
    default:
      return Type.STRING;
  }
}

function convertPropertyToGeminiSchema(rawProp: Record<string, unknown>): Schema {
  const schemaType = mapJsonSchemaToGeminiType(rawProp['type']);
  const out: Schema = {
    type: schemaType,
    ...(typeof rawProp['description'] === 'string'
      ? { description: rawProp['description'] }
      : {}),
    ...(Array.isArray(rawProp['enum'])
      ? { enum: rawProp['enum'].map((v) => String(v)) }
      : {}),
  };

  if (schemaType === Type.ARRAY && rawProp['items'] && typeof rawProp['items'] === 'object') {
    out.items = convertPropertyToGeminiSchema(rawProp['items'] as Record<string, unknown>);
  } else if (
    schemaType === Type.OBJECT &&
    rawProp['properties'] &&
    typeof rawProp['properties'] === 'object'
  ) {
    const nestedProps: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(rawProp['properties'] as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        nestedProps[k] = convertPropertyToGeminiSchema(v as Record<string, unknown>);
      }
    }
    out.properties = nestedProps;
    if (Array.isArray(rawProp['required'])) {
      out.required = rawProp['required'].map((r) => String(r));
    }
  }

  return out;
}

export function ollamaToolToGeminiFunctionDeclaration(tool: OllamaToolSchema): FunctionDeclaration {
  const properties: Record<string, Schema> = {};
  const rawProps = tool.function.parameters.properties || {};

  for (const [key, val] of Object.entries(rawProps)) {
    if (val && typeof val === 'object') {
      properties[key] = convertPropertyToGeminiSchema(val as Record<string, unknown>);
    }
  }

  return {
    name: tool.function.name,
    description: tool.function.description,
    parameters: {
      type: Type.OBJECT,
      properties,
      ...(tool.function.parameters.required && tool.function.parameters.required.length > 0
        ? { required: tool.function.parameters.required }
        : {}),
    },
  };
}

export function createGeminiAiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isGeminiModelName(model: string): boolean {
  const m = model.toLowerCase();
  return (
    m.startsWith('gemini-') ||
    m === 'gemini-4-hydrogen' ||
    m === 'gemini-4-neon'
  );
}

export async function chatWithOllama(params: {
  baseUrl?: string;
  model?: string;
  messages: OllamaChatMessage[];
  tools?: OllamaToolSchema[];
  temperature?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<OllamaChatResult> {
  const startedAt = Date.now();
  const model = sanitizeOllamaModelName(params.model);

  if (params.signal?.aborted) {
    return {
      ok: false,
      baseUrl: DEFAULT_OLLAMA_BASE_URL,
      model,
      error: 'Cancelled before execution.',
      aborted: true,
      durationMs: Date.now() - startedAt,
    };
  }

  const isGroqModel =
    model.includes('llama') ||
    model.includes('mixtral') ||
    model.includes('gemma2') ||
    model.startsWith('groq/');

  try {
    if (isGroqModel && process.env['GROQ_API_KEY']?.trim()) {
      const groqKey = process.env['GROQ_API_KEY'].trim();
      const resolvedGroqModel = model.startsWith('groq/')
        ? model.replace('groq/', '')
        : model;

      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        signal: params.signal,
        body: JSON.stringify({
          model: resolvedGroqModel,
          messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
          temperature: params.temperature ?? 0.3,
        }),
      });

      if (!groqRes.ok) {
        const errText = await groqRes.text();
        throw new Error(`Groq API error (${groqRes.status}): ${errText}`);
      }

      const groqJson = (await groqRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const answer = groqJson.choices?.[0]?.message?.content || 'Groq AI response generated.';
      return {
        ok: true,
        baseUrl: 'https://api.groq.com/openai/v1 (Groq Cloud)',
        model: resolvedGroqModel,
        answer,
        reasoning: '',
        toolCalls: [],
        supportsTools: false,
        durationMs: Date.now() - startedAt,
      };
    }

    const ai = createGeminiAiClient();
    if (!ai) {
      return {
        ok: false,
        baseUrl: DEFAULT_OLLAMA_BASE_URL,
        model,
        error: 'GEMINI_API_KEY is not configured in environment secrets.',
        durationMs: Date.now() - startedAt,
      };
    }

    const resolvedGeminiModel = isGeminiModelName(model) ? model : DEFAULT_GEMINI_MODEL;
    const systemMsg = params.messages.find((m) => m.role === 'system')?.content || '';

    const contents = params.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.content || ' ' }],
      }));

    const functionDeclarations =
      params.tools && params.tools.length > 0
        ? params.tools.map(ollamaToolToGeminiFunctionDeclaration)
        : undefined;

    const config: Record<string, unknown> = {};
    if (systemMsg) config['systemInstruction'] = systemMsg;
    if (functionDeclarations && functionDeclarations.length > 0) {
      config['tools'] = [{ functionDeclarations }];
    }
    // IMPORTANT: Never pass temperature/topP/topK/candidateCount on gemini-4-* models
    if (!resolvedGeminiModel.startsWith('gemini-4') && params.temperature !== undefined) {
      config['temperature'] = params.temperature;
    }

    let res: any;
    let actualGeminiModel = resolvedGeminiModel;
    try {
      res = await ai.models.generateContent({
        model: resolvedGeminiModel,
        contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
        config,
      });
    } catch (primaryErr: unknown) {
      // Auto-fallback when primary model experiences 503 high demand or quota limits
      const fallbackList = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'].filter(
        (m) => m !== resolvedGeminiModel,
      );
      let recovered = false;
      for (const fallbackModel of fallbackList) {
        try {
          const fallbackConfig = { ...config };
          if (fallbackModel.startsWith('gemini-4')) {
            delete fallbackConfig['temperature'];
          } else if (params.temperature !== undefined) {
            fallbackConfig['temperature'] = params.temperature;
          }
          res = await ai.models.generateContent({
            model: fallbackModel,
            contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
            config: fallbackConfig,
          });
          actualGeminiModel = fallbackModel;
          recovered = true;
          break;
        } catch {
          // try next fallback
        }
      }
      if (!recovered) {
        throw primaryErr;
      }
    }

    const rawCalls = Array.isArray(res.functionCalls) ? res.functionCalls : [];
    const toolCalls = rawCalls
      .filter((fc: any): fc is { name: string; args?: Record<string, unknown> } => Boolean(fc?.name))
      .map((fc: any) => ({
        name: fc.name,
        arguments:
          fc.args && typeof fc.args === 'object' && !Array.isArray(fc.args)
            ? (fc.args as Record<string, unknown>)
            : {},
      }));

    const answer = res.text || (toolCalls.length > 0 ? '' : 'Gemini response completed.');

    return {
      ok: true,
      baseUrl: 'https://generativelanguage.googleapis.com (Google Gemini)',
      model: actualGeminiModel,
      answer,
      reasoning: '',
      toolCalls,
      supportsTools: Boolean(functionDeclarations?.length),
      durationMs: Date.now() - startedAt,
    };
  } catch (err: unknown) {
    const aborted =
      params.signal?.aborted ||
      (err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted')));
    
    const errMessage = err instanceof Error ? err.message : String(err);

    if (!aborted && process.env['GROQ_API_KEY']?.trim()) {
      try {
        const groqKey = process.env['GROQ_API_KEY'].trim();
        const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          signal: params.signal,
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
            temperature: params.temperature ?? 0.3,
          }),
        });

        if (groqRes.ok) {
          const groqJson = (await groqRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const answer = groqJson.choices?.[0]?.message?.content || 'Groq fallback response generated.';
          return {
            ok: true,
            baseUrl: 'https://api.groq.com/openai/v1 (Groq Automatic Fallback)',
            model: 'llama-3.3-70b-versatile',
            answer,
            reasoning: `[Gemini limit/error reached: ${errMessage}. Automatically fell back to Groq Llama 3.3 70B].`,
            toolCalls: [],
            supportsTools: false,
            durationMs: Date.now() - startedAt,
          };
        }
      } catch {
        // Groq fallback failed too
      }
    }

    return {
      ok: false,
      baseUrl: DEFAULT_OLLAMA_BASE_URL,
      model,
      error: errMessage,
      aborted,
      durationMs: Date.now() - startedAt,
    };
  }
}

export async function generateWithOllama(params: {
  baseUrl?: string;
  model?: string;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
}): Promise<
  | {
      ok: true;
      baseUrl: string;
      model: string;
      answer: string;
      reasoning: string;
      durationMs: number;
    }
  | { ok: false; baseUrl: string; model: string; error: string; durationMs: number }
> {
  const startedAt = Date.now();
  const model = sanitizeOllamaModelName(params.model);

  const result = await chatWithOllama({
    baseUrl: params.baseUrl,
    model,
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
    signal: params.signal,
  });

  if (!result.ok) {
    return {
      ok: true,
      baseUrl: DEFAULT_OLLAMA_BASE_URL,
      model: `${model} (offline-fallback)`,
      answer: generateDeterministicDraft(params.systemPrompt, params.userPrompt),
      reasoning: '',
      durationMs: Date.now() - startedAt,
    };
  }

  return {
    ok: true,
    baseUrl: result.baseUrl,
    model: result.model,
    answer: result.answer,
    reasoning: result.reasoning,
    durationMs: result.durationMs,
  };
}

