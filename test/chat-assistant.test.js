const test = require('node:test');
const assert = require('node:assert/strict');
const { createHandler, readHistory } = require('../netlify/functions/chat-assistant');

function request(body, httpMethod = 'POST') {
  return {
    httpMethod,
    headers: { 'x-nf-client-connection-ip': 'test-client' },
    body: JSON.stringify(body),
  };
}

function makeHandler({ generateContent } = {}) {
  const calls = [];
  class MockGoogleGenAI {
    constructor(options) {
      this.options = options;
      this.models = {
        generateContent: async (input) => {
          calls.push({ options, input });
          return generateContent
            ? generateContent(input)
            : { text: `Mock reply ${calls.length}` };
        },
      };
    }
  }

  return {
    calls,
    handler: createHandler({
      GoogleGenAIClass: MockGoogleGenAI,
      rateLimit: () => false,
    }),
  };
}

async function withoutApiKey(callback) {
  const previous = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    return await callback();
  } finally {
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  }
}

test('rejects empty and oversized messages before calling Gemini', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const { handler, calls } = makeHandler();

  const empty = await handler(request({ message: '  ' }));
  const oversized = await handler(request({ message: 'x'.repeat(501) }));

  assert.equal(empty.statusCode, 400);
  assert.equal(oversized.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('reports missing server credentials without exposing configuration', async () => {
  await withoutApiKey(async () => {
    const { handler } = makeHandler();
    const response = await handler(request({ message: 'What is Prionto studying?' }));

    assert.equal(response.statusCode, 503);
    assert.doesNotMatch(response.body, /GEMINI_API_KEY|test-key/);
  });
});

test('uses profile knowledge and keeps consecutive turns without duplicating the current question', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const { handler, calls } = makeHandler();

  const first = await handler(request({
    message: 'What are his technical skills?',
    history: [
      { role: 'user', content: 'What is he studying?' },
      { role: 'assistant', content: 'Computer Science and Engineering at CUET.' },
      { role: 'user', content: 'What are his technical skills?' },
    ],
  }));
  const second = await handler(request({
    message: 'Which projects use those skills?',
    history: [
      { role: 'user', content: 'What are his technical skills?' },
      { role: 'assistant', content: 'C++, Python, and embedded systems.' },
    ],
  }));

  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].input.contents.length, 3);
  assert.equal(calls[0].input.contents.at(-1).parts[0].text, 'What are his technical skills?');
  assert.equal(
    calls[0].input.contents.filter((item) => item.parts[0].text === 'What are his technical skills?').length,
    1
  );
  assert.match(calls[0].input.config.systemInstruction, /CUET/);
  assert.match(calls[0].input.config.systemInstruction, /Graph Pathfinder Visualizer/);
  assert.match(calls[0].input.config.systemInstruction, /Photography/);
  assert.doesNotMatch(first.body, /test-key/);
});

test('returns a generic API failure without exposing provider error details', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const { handler } = makeHandler({
    generateContent: async () => {
      throw new Error('provider failure with secret=test-key');
    },
  });

  const response = await handler(request({ message: 'Tell me about his education.' }));

  assert.equal(response.statusCode, 502);
  assert.doesNotMatch(response.body, /provider failure|test-key/);
});

test('returns a timeout-specific response when the provider times out', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const { handler } = makeHandler({
    generateContent: async () => {
      const error = new Error('request timeout');
      error.name = 'TimeoutError';
      throw error;
    },
  });

  const response = await handler(request({ message: 'Tell me about his projects.' }));

  assert.equal(response.statusCode, 504);
  assert.match(response.body, /too long to respond/);
  assert.doesNotMatch(response.body, /test-key|request timeout/);
});

test('rate-limits requests before invoking the provider', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const calls = [];
  class MockGoogleGenAI {
    constructor() {
      this.models = {
        generateContent: async () => {
          calls.push(true);
          return { text: 'reply' };
        },
      };
    }
  }
  const handler = createHandler({
    GoogleGenAIClass: MockGoogleGenAI,
    rateLimit: () => true,
  });

  const response = await handler(request({ message: 'What does he build?' }));

  assert.equal(response.statusCode, 429);
  assert.equal(calls.length, 0);
});

test('readHistory drops an incomplete user turn and limits conversation context', () => {
  const history = readHistory([
    { role: 'assistant', content: 'Invalid leading assistant turn' },
    { role: 'user', content: 'An incomplete question' },
  ], 'current question');

  assert.deepEqual(history, []);
});
