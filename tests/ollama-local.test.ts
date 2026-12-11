import assert from 'node:assert/strict';
import test from 'node:test';
import { chatWithOllama, checkOllamaStatus, DEFAULT_OLLAMA_BASE_URL } from '../src/lib/ollama.ts';

test('Ollama status reads installed models from the local /api/tags endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ models: [{ name: 'qwen3:1.7b' }, { name: 'llama3.2:latest' }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const status = await checkOllamaStatus();
    assert.equal(requestedUrl, `${DEFAULT_OLLAMA_BASE_URL}/api/tags`);
    assert.equal(status.reachable, true);
    assert.equal(status.modelReady, true);
    assert.deepEqual(status.installedModels, ['qwen3:1.7b', 'llama3.2:latest']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('chatWithOllama sends chat requests only to the configured local Ollama endpoint', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  let requestBody: Record<string, unknown> = {};
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestedUrl = String(input);
    requestBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({
      model: 'qwen3:1.7b',
      message: { content: '<think>planning</think>Local draft ready.' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await chatWithOllama({
      baseUrl: DEFAULT_OLLAMA_BASE_URL,
      model: 'qwen3:1.7b',
      messages: [{ role: 'user', content: 'Draft a follow-up email.' }],
    });
    assert.equal(requestedUrl, `${DEFAULT_OLLAMA_BASE_URL}/api/chat`);
    assert.equal(requestBody['model'], 'qwen3:1.7b');
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.answer, 'Local draft ready.');
      assert.equal(result.reasoning, 'planning');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('chatWithOllama parses local tool calls without routing through a cloud provider', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({
    model: 'qwen3:1.7b',
    message: {
      content: '',
      tool_calls: [{ function: { name: 'create_task', arguments: { title: 'Follow up lead' } } }],
    },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

  try {
    const result = await chatWithOllama({
      model: 'qwen3:1.7b',
      messages: [{ role: 'user', content: 'Create a follow-up task.' }],
      tools: [{
        type: 'function',
        function: {
          name: 'create_task',
          description: 'Create a task',
          parameters: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] },
        },
      }],
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.toolCalls, [{ name: 'create_task', arguments: { title: 'Follow up lead' } }]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
