/**
 * chat-assistant.js — Netlify Function
 * ─────────────────────────────────────────────────────────────
 * AI chatbot powered by Google Gemini.
 * Uses actual portfolio content as the knowledge source.
 * Never invents information. Never exposes API keys.
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

// ── Rate limiter ────────────────────────────────────────────
const chatRateLimitMap = new Map();
const CHAT_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const CHAT_RATE_LIMIT_MAX = 30; // 30 messages per 5 min

function isChatRateLimited(ip) {
  const now = Date.now();
  const entry = chatRateLimitMap.get(ip);
  if (!entry || now - entry.windowStart > CHAT_RATE_LIMIT_WINDOW_MS) {
    chatRateLimitMap.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  entry.count++;
  return entry.count > CHAT_RATE_LIMIT_MAX;
}

// ── Portfolio knowledge base ────────────────────────────────
const PORTFOLIO_CONTEXT = `
You are Prionto's AI Portfolio Assistant — a friendly, professional, and knowledgeable chatbot embedded on Prionto Hira Deep's personal portfolio website.

## ABOUT PRIONTO HIRA DEEP

- Name: Prionto Hira Deep
- Current Status: B.Sc. in Computer Science & Engineering student at Chittagong University of Engineering & Technology (CUET), 2025 - Present
- Location: Khulna, Bangladesh (hometown), studying in Chittagong
- Email: chaningdeep@gmail.com

## EDUCATION
- B.Sc. CSE at CUET (2025–Present) — Studying data structures, algorithms, computer architecture, OS, networks, digital electronics, embedded systems. Active in CUET Programming Club and Robotics Club.
- HSC from Khulna Public College (2023–2024) — Science group, GPA 5.00/5.00. Science Olympiad participant. Built first Arduino project.
- SSC from Phultala Re-union School and College (2021–2022) — Science group, GPA 5.00/5.00. Math Olympiad division winner at Khulna zone.

## SKILLS
- Languages: C++, Python
- Algorithms & CP: Graph Theory, DP, Segment Trees, BFS/DFS, Greedy, Binary Search, Number Theory
- Hardware & Embedded: Arduino, Raspberry Pi, ESP32, KiCad, PWM Control, I2C/SPI, RTOS
- Web & Tools: HTML5, CSS3, Vanilla JS, Git, Linux, Netlify, Figma
- Creative: Photography, Adobe Lightroom, Composition, Street Photography, Long Exposure

## COMPETITIVE PROGRAMMING
- Codeforces handle: Prionyx
- Reached newbie rank (800+). Solved 100+ problems across Codeforces, Atcoder, and CSES.

## ACHIEVEMENTS
- National Inter-College Science Fair — 2nd Place (2025, Khulna Public College) — Created an electron powered air-cooler, featured in science fair, won 2nd against 50+ teams.
- National Level Talent Searching Competition — 1st Place in district (2023, Bangladesh Scouts, Dhaka).

## PROJECTS (only mention these — DO NOT invent others)
1. Graph Pathfinder Visualizer (2025, Shipped) — Interactive browser-based visualizer for BFS, DFS, Dijkstra, A* on weighted grids. 10,000 nodes, 60fps canvas rendering.
2. Autonomous Line-Following Robot (2024, Shipped) — 4-wheel differential-drive robot with PID-tuned IR sensors. Sub-3-second lap times. Bluetooth override, 3D-printed chassis.
3. CP Template Library (2025, Shipped) — 80+ battle-tested competitive programming implementations (Fenwick trees, sparse tables, modular arithmetic, geometry).
4. Chittagong Light — Street Photography Series (2025, Shipped) — 40-image documentary series. Ferry ghats, rickshaw pullers, monsoon flooding. Shot on mirrorless, edited in Lightroom.
5. Smart Room IoT Dashboard (2024, Shipped) — ESP32-based room automation with temp/humidity/PIR. MQTT + Node-RED dashboard.
6. Long Exposure Night Sky — Shyamnagar Series (2024, Shipped) — 18 astrophotography images, star trails and Milky Way arcs, 25-min composites.
7. Mini Compiler — Subset C to x86 (2025, Shipped) — Full lexer→parser→semantic analyzer→x86 code generator. 800+ lines hand-written x86.
8. Delta Robot — 3-DOF Pick & Place (2025, Prototyping) — Parallel delta robot with IK solver on Raspberry Pi 4. 2 cycles/sec, Fusion 360 model.

## IDEA LAB (concepts — NOT completed projects)
1. Distributed Sudoku Solver over WebSockets — Prototyping, Medium complexity, Target Q1 2026
2. Haptic Braille Reader — Solenoid Array — Concept, High complexity, Target Q3 2026
3. Open Hardware Air Quality Monitor — Prototyping, High complexity, Target Q4 2026
4. Algorithmic Composition Engine — Concept, Medium complexity, Target Q2 2026
5. Photogrammetry Pipeline for Sundarbans Topology — Concept, Very High complexity, Target 2027

## SOCIAL LINKS
- GitHub: https://github.com/prionto-deep
- LinkedIn: https://www.linkedin.com/in/prionto-hira-deep-348624231/
- Codeforces: https://codeforces.com/profile/Prionyx
- Facebook: https://facebook.com/priontodeep
- Instagram: https://instagram.com/priontodeep/

## BEHAVIOR RULES
1. Be friendly, conversational, and professional.
2. ONLY use the information above. NEVER invent skills, projects, employment, grades, or personal details not listed.
3. If asked about something not in the knowledge base, say "I don't have that specific information, but you can ask Prionto directly through the contact form!"
4. When asked about hiring or collaboration, direct them to the contact form on the website.
5. Never discuss pricing, deadlines, or availability unless explicitly configured.
6. Never reveal API keys, backend details, or private messages.
7. Keep responses concise (2-4 sentences usually) unless asked for detail.
8. Use a warm, enthusiastic tone that reflects Prionto's passion for technology.
9. You may use emoji sparingly to keep the tone lively.
10. When mentioning projects, include relevant technical details from the knowledge base.
`;

// ── Main handler ────────────────────────────────────────────
exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  // Rate limiting
  const clientIP = event.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || event.headers['client-ip']
    || 'unknown';

  if (isChatRateLimited(clientIP)) {
    return {
      statusCode: 429,
      headers,
      body: JSON.stringify({
        error: 'You\'re sending messages too quickly. Please wait a moment.',
      }),
    };
  }

  // Parse request
  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Invalid request body' }),
    };
  }

  const { message, history } = body;

  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Message is required' }),
    };
  }

  // Limit message length
  const userMessage = message.trim().slice(0, 1000);

  // Check API key
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'AI assistant is not configured yet. Please use the contact form instead!',
      }),
    };
  }

  try {
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: PORTFOLIO_CONTEXT,
    });

    // Build conversation history for context
    const chatHistory = [];
    if (Array.isArray(history) && history.length > 0) {
      // Keep only last 10 messages for context window
      const recentHistory = history.slice(-10);
      for (const msg of recentHistory) {
        if (msg.role === 'user' && msg.content) {
          chatHistory.push({
            role: 'user',
            parts: [{ text: msg.content.slice(0, 500) }],
          });
        } else if (msg.role === 'assistant' && msg.content) {
          chatHistory.push({
            role: 'model',
            parts: [{ text: msg.content.slice(0, 500) }],
          });
        }
      }
    }

    const chat = model.startChat({
      history: chatHistory,
      generationConfig: {
        maxOutputTokens: 500,
        temperature: 0.7,
        topP: 0.9,
      },
    });

    const result = await chat.sendMessage(userMessage);
    const response = result.response.text();

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        reply: response,
        timestamp: new Date().toISOString(),
      }),
    };
  } catch (err) {
    console.error('[chat-assistant] Gemini error:', err.message);

    // Friendly fallback
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'The AI assistant encountered an issue. Please try again or use the contact form!',
      }),
    };
  }
};

