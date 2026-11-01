/**
 * admin-messages.js — Netlify Function
 * ─────────────────────────────────────────────────────────────
 * Admin dashboard API for managing contact form messages.
 * Protected by Supabase Auth — requires valid JWT.
 */

const { createClient } = require('@supabase/supabase-js');

// ── Verify Supabase JWT ─────────────────────────────────────
async function verifyAuth(event) {
  const authHeader = event.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { authenticated: false, error: 'Missing authorization header' };
  }

  const token = authHeader.replace('Bearer ', '');
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return { authenticated: false, error: 'Server configuration error' };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return { authenticated: false, error: 'Invalid or expired token' };
    }
    return { authenticated: true, user, supabase };
  } catch (err) {
    return { authenticated: false, error: 'Authentication failed' };
  }
}

// ── Main handler ────────────────────────────────────────────
exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, PATCH, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  // Preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  // Authenticate
  const auth = await verifyAuth(event);
  if (!auth.authenticated) {
    return {
      statusCode: 401,
      headers,
      body: JSON.stringify({ error: auth.error }),
    };
  }

  const { supabase } = auth;
  const params = event.queryStringParameters || {};

  try {
    // ── GET: List messages ──────────────────────────────────
    if (event.httpMethod === 'GET') {
      const page = parseInt(params.page || '1', 10);
      const limit = Math.min(parseInt(params.limit || '20', 10), 100);
      const status = params.status; // 'new', 'read', 'replied', 'archived'
      const offset = (page - 1) * limit;

      let query = supabase
        .from('messages')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (status) {
        query = query.eq('status', status);
      }

      const { data, error, count } = await query;

      if (error) throw error;

      // Also get stats
      const { data: statsData } = await supabase
        .from('messages')
        .select('status');

      const stats = {
        total: statsData?.length || 0,
        new: statsData?.filter(m => m.status === 'new').length || 0,
        read: statsData?.filter(m => m.status === 'read').length || 0,
        replied: statsData?.filter(m => m.status === 'replied').length || 0,
        archived: statsData?.filter(m => m.status === 'archived').length || 0,
      };

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          messages: data,
          total: count,
          page,
          limit,
          stats,
        }),
      };
    }

    // ── PATCH: Update message status ────────────────────────
    if (event.httpMethod === 'PATCH') {
      const body = JSON.parse(event.body);
      const { id, status } = body;

      if (!id) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Message ID is required' }),
        };
      }

      const validStatuses = ['new', 'read', 'replied', 'archived'];
      if (status && !validStatuses.includes(status)) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: `Invalid status. Use: ${validStatuses.join(', ')}` }),
        };
      }

      const updates = {};
      if (status) updates.status = status;

      const { data, error } = await supabase
        .from('messages')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ message: data }),
      };
    }

    // ── DELETE: Delete a message ────────────────────────────
    if (event.httpMethod === 'DELETE') {
      const id = params.id;
      if (!id) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Message ID is required' }),
        };
      }

      const { error } = await supabase
        .from('messages')
        .delete()
        .eq('id', id);

      if (error) throw error;

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ success: true }),
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };

  } catch (err) {
    console.error('[admin-messages] Error:', err.message);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};

