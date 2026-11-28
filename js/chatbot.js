/**
 * chatbot.js — AI Portfolio Assistant Frontend
 * ─────────────────────────────────────────────────────────────
 * Floating chatbot UI that communicates with the Gemini-powered
 * Netlify Function. Matches the site's design system.
 */

// ── State ───────────────────────────────────────────────────
let chatOpen = false;
let chatHistory = [];
let isSending = false;
let closeTimer;

// ── Suggested prompts ───────────────────────────────────────
const SUGGESTED_PROMPTS = [
  { text: 'Tell me about your skills', icon: '🎯' },
  { text: 'Show me your best projects', icon: '🚀' },
  { text: 'I want to hire you', icon: '💼' },
  { text: 'Can we collaborate?', icon: '🤝' },
  { text: 'Tell me about your Idea Lab', icon: '💡' },
];

// ── Init ────────────────────────────────────────────────────
export function initChatbot() {
  injectChatbotHTML();
  bindChatbotEvents();
}

// ── Inject HTML ─────────────────────────────────────────────
function injectChatbotHTML() {
  const chatbot = document.createElement('div');
  chatbot.id = 'chatbot-container';
  chatbot.innerHTML = `
    <!-- Floating Toggle Button -->
    <button
      id="chatbot-toggle"
      class="chatbot-toggle"
      aria-label="Open AI assistant"
      title="Chat with Prionto's AI assistant"
    >
      <svg class="chatbot-toggle-icon chatbot-toggle-icon--chat" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
        <path d="M8 10h.01M12 10h.01M16 10h.01" stroke-width="2.5"/>
      </svg>
      <svg class="chatbot-toggle-icon chatbot-toggle-icon--close" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
        <path d="M18 6L6 18M6 6l12 12"/>
      </svg>
      <span class="chatbot-toggle-pulse" aria-hidden="true"></span>
    </button>

    <!-- Chat Window -->
    <div id="chatbot-window" class="chatbot-window" role="dialog" aria-label="AI Assistant Chat" hidden>
      <!-- Header -->
      <div class="chatbot-header">
        <div class="chatbot-header-info">
          <div class="chatbot-avatar" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2a10 10 0 00-7.07 17.07l-1.34 1.34A1 1 0 005 22h7a10 10 0 000-20z"/>
              <path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.5"/>
            </svg>
          </div>
          <div>
            <span class="chatbot-header-name">Prionto's AI Assistant</span>
            <span class="chatbot-header-status">
              <span class="chatbot-status-dot" aria-hidden="true"></span>
              Online
            </span>
          </div>
        </div>
        <div class="chatbot-header-actions">
          <button id="chatbot-clear" class="chatbot-header-btn" title="Clear conversation" aria-label="Clear conversation">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
              <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
            </svg>
          </button>
          <button id="chatbot-minimize" class="chatbot-header-btn" title="Close chat" aria-label="Close chat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
      </div>

      <!-- Messages -->
      <div id="chatbot-messages" class="chatbot-messages" role="log" aria-live="polite">
        <!-- Welcome message -->
        <div class="chatbot-msg chatbot-msg--assistant">
          <div class="chatbot-msg-content">
            <p>Hey there! 👋 I'm Prionto's AI assistant. I can tell you about his skills, projects, Idea Lab experiments, or help you get in touch.</p>
            <p>What would you like to know?</p>
          </div>
        </div>
        <!-- Suggested prompts -->
        <div class="chatbot-suggestions" id="chatbot-suggestions">
          ${SUGGESTED_PROMPTS.map(p => `
            <button class="chatbot-suggestion-btn" data-prompt="${p.text}">
              <span class="chatbot-suggestion-icon">${p.icon}</span>
              ${p.text}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Input -->
      <form id="chatbot-form" class="chatbot-input-area" autocomplete="off">
        <input
          id="chatbot-input"
          type="text"
          class="chatbot-input"
          placeholder="Ask me anything about Prionto…"
          aria-label="Type your message"
          maxlength="500"
          autocomplete="off"
        />
        <button type="submit" id="chatbot-send" class="chatbot-send-btn" aria-label="Send message" disabled>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>
          </svg>
        </button>
      </form>
    </div>
  `;

  document.body.appendChild(chatbot);
}

// ── Bind Events ─────────────────────────────────────────────
function bindChatbotEvents() {
  const toggle = document.getElementById('chatbot-toggle');
  const window_ = document.getElementById('chatbot-window');
  const form = document.getElementById('chatbot-form');
  const input = document.getElementById('chatbot-input');
  const sendBtn = document.getElementById('chatbot-send');
  const clearBtn = document.getElementById('chatbot-clear');
  const minimizeBtn = document.getElementById('chatbot-minimize');
  const suggestionsEl = document.getElementById('chatbot-suggestions');

  // Toggle chat
  toggle?.addEventListener('click', () => {
    chatOpen = !chatOpen;
    toggle.classList.toggle('chatbot-toggle--open', chatOpen);
    if (chatOpen) {
      window.clearTimeout(closeTimer);
      window_.hidden = false;
      requestAnimationFrame(() => window_.classList.add('chatbot-window--open'));
      input?.focus();
    } else {
      window_.classList.remove('chatbot-window--open');
      closeTimer = window.setTimeout(() => { window_.hidden = true; }, 420);
    }
  });

  // Minimize
  minimizeBtn?.addEventListener('click', () => {
    chatOpen = false;
    toggle.classList.remove('chatbot-toggle--open');
    window_.classList.remove('chatbot-window--open');
    closeTimer = window.setTimeout(() => { window_.hidden = true; }, 420);
  });

  // Input enable/disable send button
  input?.addEventListener('input', () => {
    sendBtn.disabled = !input.value.trim();
  });

  // Send message
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input?.value?.trim();
    if (!text || isSending) return;
    await sendMessage(text);
    input.value = '';
    sendBtn.disabled = true;
  });

  // Suggested prompts
  suggestionsEl?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.chatbot-suggestion-btn');
    if (!btn || isSending) return;
    const prompt = btn.dataset.prompt;
    suggestionsEl.remove();
    await sendMessage(prompt);
  });

  // Clear conversation
  clearBtn?.addEventListener('click', () => {
    chatHistory = [];
    const messagesEl = document.getElementById('chatbot-messages');
    if (messagesEl) {
      messagesEl.innerHTML = `
        <div class="chatbot-msg chatbot-msg--assistant">
          <div class="chatbot-msg-content">
            <p>Conversation cleared! 🔄 How can I help you?</p>
          </div>
        </div>
        <div class="chatbot-suggestions" id="chatbot-suggestions">
          ${SUGGESTED_PROMPTS.map(p => `
            <button class="chatbot-suggestion-btn" data-prompt="${p.text}">
              <span class="chatbot-suggestion-icon">${p.icon}</span>
              ${p.text}
            </button>
          `).join('')}
        </div>
      `;
      // Re-bind suggestions
      document.getElementById('chatbot-suggestions')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('.chatbot-suggestion-btn');
        if (!btn || isSending) return;
        document.getElementById('chatbot-suggestions')?.remove();
        await sendMessage(btn.dataset.prompt);
      });
    }
  });

  // Escape key closes chat
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && chatOpen) {
      minimizeBtn?.click();
    }
  });
}

// ── Send message ────────────────────────────────────────────
async function sendMessage(text) {
  if (isSending) return;
  isSending = true;

  const messagesEl = document.getElementById('chatbot-messages');
  if (!messagesEl) return;

  // Add user message
  appendMessage('user', text);
  chatHistory.push({ role: 'user', content: text });

  // Show typing indicator
  const typingEl = showTypingIndicator(messagesEl);

  try {
    const res = await fetch('/.netlify/functions/chat-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        history: chatHistory,
      }),
    });

    const data = await res.json();

    // Remove typing indicator
    typingEl?.remove();

    if (res.ok && data.reply) {
      appendMessage('assistant', data.reply);
      chatHistory.push({ role: 'assistant', content: data.reply });
    } else {
      appendMessage('assistant', data.error || 'Sorry, I encountered an issue. Please try again!');
    }
  } catch (err) {
    typingEl?.remove();
    appendMessage('assistant', 'I\'m having trouble connecting. Please check your internet or try the contact form!');
  }

  isSending = false;
}

// ── Append message to chat ──────────────────────────────────
function appendMessage(role, content) {
  const messagesEl = document.getElementById('chatbot-messages');
  if (!messagesEl) return;

  const msgEl = document.createElement('div');
  msgEl.className = `chatbot-msg chatbot-msg--${role}`;
  
  // Simple markdown: bold, links, line breaks
  const formatted = content
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(.*?)\]\((https?:\/\/.*?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\n/g, '<br>');

  msgEl.innerHTML = `<div class="chatbot-msg-content">${formatted}</div>`;

  messagesEl.appendChild(msgEl);
  messagesEl.scrollTop = messagesEl.scrollHeight;

  // Animate in
  requestAnimationFrame(() => msgEl.classList.add('chatbot-msg--visible'));
}

// ── Typing indicator ────────────────────────────────────────
function showTypingIndicator(container) {
  const el = document.createElement('div');
  el.className = 'chatbot-typing';
  el.innerHTML = `
    <div class="chatbot-typing-dots">
      <span></span><span></span><span></span>
    </div>
  `;
  container.appendChild(el);
  container.scrollTop = container.scrollHeight;
  return el;
}

