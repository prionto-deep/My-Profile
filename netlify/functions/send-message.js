/**
 * send-message.js — Netlify Function
 * ─────────────────────────────────────────────────────────────
 * Handles contact form submissions:
 *   1. Validates & sanitizes input
 *   2. Rate-limits by IP (in-memory, resets per cold start)
 *   3. Sends email to owner via Resend
 *   4. Sends confirmation email to visitor
 *   5. Stores message in Supabase
 */

const { Resend } = require('resend');
const { createClient } = require('@supabase/supabase-js');

// ── Rate limiter (in-memory — resets on cold start) ─────────
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX = 5; // max 5 submissions per window per IP

function isRateLimited(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  entry.count++;
  if (entry.count > RATE_LIMIT_MAX) return true;
  return false;
}

// ── Input sanitization ──────────────────────────────────────
function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .trim()
    .slice(0, 5000); // max length
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

// ── Main handler ────────────────────────────────────────────
exports.handler = async (event) => {
  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  // Preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  // Only POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  // Rate limit check
  const clientIP = event.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || event.headers['client-ip']
    || 'unknown';

  if (isRateLimited(clientIP)) {
    return {
      statusCode: 429,
      headers,
      body: JSON.stringify({
        error: 'Too many messages. Please try again in 15 minutes.',
      }),
    };
  }

  // Parse body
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

  // Validate fields
  const name = sanitize(body.name);
  const email = sanitize(body.email);
  const subject = sanitize(body.subject) || 'No Subject';
  const message = sanitize(body.message);

  if (!name || name.length < 2) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Please enter your name (at least 2 characters).' }),
    };
  }

  if (!email || !isValidEmail(email)) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Please enter a valid email address.' }),
    };
  }

  if (!message || message.length < 10) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Please write a message (at least 10 characters).' }),
    };
  }

  // Honeypot check (spam bot detection)
  if (body.honeypot) {
    // Silently accept but don't process (fools bots)
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, message: 'Message sent successfully!' }),
    };
  }

  // ── Environment variables ────────────────────────────────
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  const OWNER_EMAIL = process.env.OWNER_EMAIL;
  const SENDER_EMAIL = process.env.SENDER_EMAIL || 'onboarding@resend.dev';
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // ── Send emails via Resend ───────────────────────────────
  let emailSent = false;
  if (RESEND_API_KEY && OWNER_EMAIL) {
    try {
      const resend = new Resend(RESEND_API_KEY);

      // 1. Send to owner
      await resend.emails.send({
        from: SENDER_EMAIL,
        to: OWNER_EMAIL,
        replyTo: email,
        subject: `[Portfolio] ${subject} — from ${name}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 24px; background: #0E0E10; color: #F0F0F2; border-radius: 12px;">
            <h2 style="margin: 0 0 8px; font-size: 20px; font-weight: 500; color: #A8B4C8;">New Portfolio Message</h2>
            <p style="color: #8A8A96; font-size: 13px; margin: 0 0 24px;">Received from your portfolio contact form</p>
            
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
              <tr>
                <td style="padding: 8px 0; color: #52525C; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; font-family: monospace; vertical-align: top; width: 80px;">Name</td>
                <td style="padding: 8px 0; color: #F0F0F2; font-size: 14px;">${name}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #52525C; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; font-family: monospace; vertical-align: top;">Email</td>
                <td style="padding: 8px 0; color: #F0F0F2; font-size: 14px;"><a href="mailto:${email}" style="color: #A8B4C8;">${email}</a></td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #52525C; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; font-family: monospace; vertical-align: top;">Subject</td>
                <td style="padding: 8px 0; color: #F0F0F2; font-size: 14px;">${subject}</td>
              </tr>
            </table>
            
            <div style="background: #141416; border: 1px solid rgba(255,255,255,0.07); border-radius: 8px; padding: 16px; margin-bottom: 24px;">
              <p style="color: #52525C; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; font-family: monospace; margin: 0 0 8px;">Message</p>
              <p style="color: #F0F0F2; font-size: 14px; line-height: 1.6; margin: 0; white-space: pre-wrap;">${message}</p>
            </div>
            
            <p style="color: #52525C; font-size: 11px; font-family: monospace; margin: 0;">
              Reply directly to this email to respond to ${name}.
            </p>
          </div>
        `,
      });

      // 2. Send confirmation to visitor
      await resend.emails.send({
        from: SENDER_EMAIL,
        to: email,
        subject: `Thanks for reaching out, ${name}!`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 24px; background: #0E0E10; color: #F0F0F2; border-radius: 12px;">
            <h2 style="margin: 0 0 8px; font-size: 20px; font-weight: 500; color: #A8B4C8;">Message Received! ✓</h2>
            <p style="color: #8A8A96; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
              Hi ${name}, thanks for reaching out through my portfolio. I've received your message and will get back to you within 48 hours.
            </p>
            
            <div style="background: #141416; border: 1px solid rgba(255,255,255,0.07); border-radius: 8px; padding: 16px; margin-bottom: 24px;">
              <p style="color: #52525C; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; font-family: monospace; margin: 0 0 8px;">Your message</p>
              <p style="color: #8A8A96; font-size: 13px; line-height: 1.6; margin: 0; white-space: pre-wrap;">${message}</p>
            </div>
            
            <p style="color: #8A8A96; font-size: 13px; line-height: 1.6; margin: 0;">
              — Prionto Hira Deep<br>
              <a href="https://prionto-profile.netlify.app" style="color: #A8B4C8;">prionto-profile.netlify.app</a>
            </p>
          </div>
        `,
      });

      emailSent = true;
    } catch (err) {
      console.error('[send-message] Resend error:', err.message);
      // Continue — still store in Supabase
    }
  }

  // ── Store in Supabase ────────────────────────────────────
  let stored = false;
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

      const { error } = await supabase.from('messages').insert({
        name,
        email,
        subject,
        message,
        status: 'new',
        ip_address: clientIP,
        email_sent: emailSent,
      });

      if (error) throw error;
      stored = true;
    } catch (err) {
      console.error('[send-message] Supabase error:', err.message);
    }
  }

  // If neither email nor storage worked, report an error
  if (!emailSent && !stored) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Message could not be delivered. Please try emailing directly at chaningdeep@gmail.com',
      }),
    };
  }

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      success: true,
      message: 'Message sent successfully! I\'ll get back to you within 48 hours.',
      emailSent,
      stored,
    }),
  };
};

