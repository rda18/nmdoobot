// nmdoobot - Telegram two-way private chat bot with Cloudflare Turnstile gate
// Env (primary, reuses nmdoobot secrets): ENV_BOT_TOKEN, ENV_ADMIN_UID, ENV_BOT_SECRET,
//   ENV_TURNSTILE_SITE_KEY, ENV_TURNSTILE_SECRET_KEY
// Fallback (legacy nmdoobot names): BOT_TOKEN, ADMIN_UID, BOT_SECRET, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY
// KV binding: NMDOOBOT

export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, ctx); }
    catch (e) { console.error(e); return json({ ok: false, error: String(e?.message || e) }, 500); }
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function html(body, status = 200) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } });
}
function errPage(m,s=400){return html('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;display:grid;place-items:center;min-height:100dvh;margin:0;background:#f5f5f7"><div style="background:#fff;padding:32px;border-radius:20px;text-align:center;box-shadow:0 8px 30px #0001"><div class="shield" style="width:84px;height:84px;margin:0 auto;filter:drop-shadow(0 8px 16px rgba(36,86,230,.35))"><svg viewBox="0 0 100 100" width="84" height="84"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4da3ff"/><stop offset="1" stop-color="#2456e6"/></linearGradient></defs><path d="M50 5 L85 18 V45 C85 70 68 88 50 95 C32 88 15 70 15 45 V18 Z" fill="url(#g)"/><path d="M35 50 L46 61 L66 38" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>'+esc(m)+'</h2><p style="color:#888;font-size:13px">Secured by Cloudflare</p></div></body>',s);} function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));} function timingSafeEqual(a, b) { a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Resolve config: prefer ENV_* (existing nmdoobot secrets), fall back to plain names.
function cfg(env) {
  return {
    BOT_TOKEN: env.ENV_BOT_TOKEN || env.BOT_TOKEN,
    ADMIN_UID: env.ENV_ADMIN_UID || env.ADMIN_UID,
    BOT_SECRET: env.ENV_BOT_SECRET || env.BOT_SECRET,
    TURNSTILE_SITE_KEY: env.ENV_TURNSTILE_SITE_KEY || env.TURNSTILE_SITE_KEY,
    TURNSTILE_SECRET_KEY: env.ENV_TURNSTILE_SECRET_KEY || env.TURNSTILE_SECRET_KEY,
  };
}

const verifiedCache = new Map(); const seenUpdates = new Set(); async function tg(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${cfg(env).BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  return res.json().catch(() => ({ ok: false }));
}
const send = (env, chat_id, text, extra = {}) => tg(env, 'sendMessage', { chat_id, text, ...extra });

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/') return new Response('nmdoobot running');
  if (url.pathname === '/registerWebhook') return registerWebhook(request, url, env);
  if (url.pathname === '/webhook
  if (url.pathname === '/verify') return verifyPage(url, env);
  if (url.pathname === '/verify_submit' && request.method === 'POST') return verifySubmit(request, env);
  return new Response('Not Found', { status: 404 });
}

async function debugInfo(request, url, env, ctx) { const key = url.searchParams.get('key') || ''; if (!timingSafeEqual(key, cfg(env).BOT_SECRET)) return json({ ok: false, error: 'unauthorized' }, 403); const t0 = Date.now(); const [info, me] = await Promise.all([tg(env, 'getWebhookInfo', {}), tg(env, 'getMe', {})]); const tgMs = Date.now() - t0; let sim = null; if (url.pathname === '/selfTest') { const admin = String(cfg(env).ADMIN_UID); const mk = (uid) => new Request(url.origin + '/endpoint', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': cfg(env).BOT_SECRET }, body: JSON.stringify({ update_id: (Date.now() % 100000000) * 10 + (Number(uid) % 10), message: { message_id: 1, date: Math.floor(Date.now() / 1000), chat: { id: Number(uid), type: 'private' }, from: { id: Number(uid), first_name: 'SelfTest' }, text: '/start' } }) }); const ta = Date.now(); const r1 = await webhook(mk(admin), env, ctx); const adminMs = Date.now() - ta; const tv = Date.now(); const r2 = await webhook(mk('999000111'), env, ctx); const visitorMs = Date.now() - tv; sim = { adminMs: adminMs, visitorMs: visitorMs, adminStatus: r1.status, adminBody: await r1.text(), visitorStatus: r2.status, visitorBody: await r2.text() }; } return json({ ok: true, timing: { tgParallelMs: tgMs, totalMs: Date.now() - t0 }, webhookInfo: info, me: me, sim: sim }); } async function registerWebhook(request, url, env) {
  const key = url.searchParams.get('key') || url.searchParams.get('secret') || request.headers.get('X-Admin-Key');
  if (!timingSafeEqual(key, cfg(env).BOT_SECRET)) return json({ ok: false, error: 'unauthorized' }, 403);
  const hook = `${url.origin}/endpoint`;
  const r = await tg(env, 'setWebhook', { url: hook, secret_token: cfg(env).BOT_SECRET, allowed_updates: ['message', 'callback_query'] });
  return json(r, r.ok ? 200 : 502);
}

async function verifyPage(url, env) {
  const uid = url.searchParams.get('uid') || ''; const name = (url.searchParams.get('name') || '').slice(0, 64);
  if (!/^\d+$/.test(uid)) return errPage('链接无效',400);
  const nonce = url.searchParams.get('nonce') || ''; if (!nonce || await env.NMDOOBOT.get(`nonce:${nonce}`) !== uid) return errPage('链接无效或已过期',400);
  await env.NMDOOBOT.put(`nonce:${nonce}`, uid, { expirationTtl: 600 });
  return html(`<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>验证</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script><script>try{Telegram.WebApp.ready();Telegram.WebApp.expand();}catch(e){}</script><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<style>:root{color-scheme:light dark}body{font-family:system-ui;display:grid;place-items:center;min-height:100dvh;margin:0;padding-top:15vh;box-sizing:border-box;background:#f5f5f7}.shield{width:84px;height:84px;margin:0 auto;filter:drop-shadow(0 8px 16px rgba(36,86,230,.35))}5f5f7}.card{background:#fff;padding:32px;border-radius:20px;text-align:center;box-shadow:0 8px 30px #0001}button{margin-top:16px;padding:12px 28px;border:0;border-radius:999px;background:#0071e3;color:#fff;font-size:16px}@media(prefers-color-scheme:dark){body{background:#111}.card{background:#1c1c1e;color:#fff}}</style></head>
<body><div class="card"><div class="shield" style="width:84px;height:84px;margin:0 auto;filter:drop-shadow(0 8px 16px rgba(36,86,230,.35))"><svg viewBox="0 0 100 100" width="84" height="84"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4da3ff"/><stop offset="1" stop-color="#2456e6"/></linearGradient></defs><path d="M50 5 L85 18 V45 C85 70 68 88 50 95 C32 88 15 70 15 45 V18 Z" fill="url(#g)"/><path d="M35 50 L46 61 L66 38" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>人机验证</h2><p>Security Check</p><p>${esc(name)}</p>
<form id="verifyForm" method="POST" action="/verify_submit"><input type="hidden" name="nonce" value="${esc(nonce)}">
<div class="cf-turnstile" data-size="flexible" data-callback="onVerify" data-sitekey="${esc(cfg(env).TURNSTILE_SITE_KEY)}"></div>
<p>请点击上方框体验证</p></form><script>function onVerify(){document.getElementById('verifyForm').submit();}</script><p style="color:#888;font-size:13px">Secured by Cloudflare</p></div></body></html>`);
}

async function verifySubmit(request, env) {
  const form = await request.formData();
  const nonce = form.get('nonce') || '';
  const token = form.get('cf-turnstile-response') || '';
  const uid = await env.NMDOOBOT.get(`nonce:${nonce}`);
  if (!uid) return errPage('链接已过期，请重新发送 /start',400);
  const body = new URLSearchParams({ secret: cfg(env).TURNSTILE_SECRET_KEY, response: token, remoteip: request.headers.get('CF-Connecting-IP') || '' });
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body }).then(x => x.json()).catch(() => ({ success: false }));
  if (!r.success) return errPage('验证失败，请重试',403);
  await env.NMDOOBOT.delete(`nonce:${nonce}`);
  await env.NMDOOBOT.put(`verified:${uid}`, '1', { expirationTtl: 30 * 24 * 3600 }); verifiedCache.set(uid, Date.now() + 30 * 24 * 3600 * 1000);
  await send(env, uid, '✅ 验证通过，现在可以直接发消息了。');
  return html('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;text-align:center;padding:48px"><div class="shield" style="width:84px;height:84px;margin:0 auto;filter:drop-shadow(0 8px 16px rgba(36,86,230,.35))"><svg viewBox="0 0 100 100" width="84" height="84"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4da3ff"/><stop offset="1" stop-color="#2456e6"/></linearGradient></defs><path d="M50 5 L85 18 V45 C85 70 68 88 50 95 C32 88 15 70 15 45 V18 Z" fill="url(#g)"/><path d="M35 50 L46 61 L66 38" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>✅ 验证通过</h2><p>回到 Telegram 发消息吧</p><script src="https://telegram.org/js/telegram-web-app.js"></script><script>try{Telegram.WebApp.ready();setTimeout(()=>{try{Telegram.WebApp.close();}catch(e){}},800);}catch(e){}</script></body>');
}

async function webhook(request, env, ctx) {
  if (!timingSafeEqual(request.headers.get('X-Telegram-Bot-Api-Secret-Token'), cfg(env).BOT_SECRET)) return json({ ok: false }, 403);
  const update = await request.json().catch(() => null); if (update?.update_id) { if (seenUpdates.has(update.update_id)) return json({ ok: true }); seenUpdates.add(update.update_id); if (seenUpdates.size > 5000) seenUpdates.clear(); }
  if (update?.callback_query) { const cq = update.callback_query; if (String(cq.from.id) !== String(cfg(env).ADMIN_UID)) return json({ ok: true }); const [act, target] = (cq.data || '').split(':'); if ((act === 'block' || act === 'unblock') && target) { if (act === 'block') await env.NMDOOBOT.put(`blocked:${target}`, '1'); else await env.NMDOOBOT.delete(`blocked:${target}`); await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: act === 'block' ? '已屏蔽' : '已解除' }); await tg(env, 'editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: (cq.message.text || '') + '
' + (act === 'block' ? '🚫 已屏蔽' : '✅ 已解除') }); } return json({ ok: true }); } if (!update?.message) return json({ ok: true });
  const msg = update.message;
  if (msg.chat?.type !== 'private') return json({ ok: true });
  const uid = String(msg.from.id);
  const admin = String(cfg(env).ADMIN_UID);
  const origin = new URL(request.url).origin;

  // Admin side
  if (uid === admin) {
    const text = msg.text || '';
    if (text === '/block' || text.startsWith('/block ') || text === '/unblock' || text.startsWith('/unblock ')) {
      const target = (text.split(/\s+/)[1] || (msg.reply_to_message ? await env.NMDOOBOT.get(`map:${msg.reply_to_message.message_id}`) : ''));
      if (!target) { await send(env, admin, '用法：回复访客消息发 /block，或 /block 用户ID'); return json({ ok: true }); }
      if (text === '/block' || text.startsWith('/block ')) await env.NMDOOBOT.put(`blocked:${target}`, '1');
      else await env.NMDOOBOT.delete(`blocked:${target}`);
      await send(env, admin, `${(text === '/block' || text.startsWith('/block ')) ? '🚫 已屏蔽' : '✅ 已解除'} ${target}`);
      return json({ ok: true });
    }
    if (msg.reply_to_message) {
      const target = await env.NMDOOBOT.get(`map:${msg.reply_to_message.message_id}`);
      if (target) {
        const r = await tg(env, 'copyMessage', { chat_id: target, from_chat_id: admin, message_id: msg.message_id });
        if (!r.ok) await send(env, admin, '发送失败，对方可能已屏蔽机器人。');
      } else await send(env, admin, '找不到对应访客，请回复访客的那条消息。');
    } else if (text === '/start') {
      await send(env, admin, '👋 管理员模式：访客消息会转发到这里，回复任意一条即可回复访客。\n/block 屏蔽（回复访客消息时发送）');
    }
    return json({ ok: true });
  }

  // Visitor side
  if (await env.NMDOOBOT.get(`blocked:${uid}`)) return json({ ok: true });
  let verified = verifiedCache.get(uid) > Date.now() ? '1' : null; if (!verified) { verified = await env.NMDOOBOT.get(`verified:${uid}`, { cacheTtl: 30 }); if (verified) verifiedCache.set(uid, Date.now() + 30 * 24 * 3600 * 1000); } if (!verified) { const nonce = crypto.randomUUID(); await env.NMDOOBOT.put(`nonce:${nonce}`, uid, { expirationTtl: 600 }); await send(env, uid, `Security Check / 安全验证

Please complete the human verification to continue.
请完成人机验证后继续私聊。`, { reply_markup: { inline_keyboard: [[{ text: '🤖点击验证(Verify)', web_app: { url: origin + '/verify?uid=' + uid + '&nonce=' + nonce + '&name=' + encodeURIComponent([msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || msg.from.username || '') } }]] } });
    return json({ ok: true });
  }
  if (msg.text === '/start') { await send(env, uid, `👋 Welcome / 欢迎

✅ Verified. Send your message here.
已验证，直接发送消息即可。`); return json({ ok: true }); }

  const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ');
  let copied; if (msg.text) { copied = await send(env, admin, `<b>${esc(name)}</b>${msg.from.username ? ' @' + esc(msg.from.username) : ''}
🆔 <code>${uid}</code>

${esc(msg.text)}`, { parse_mode: 'HTML' }); } else { copied = await tg(env, 'copyMessage', { chat_id: admin, from_chat_id: uid, message_id: msg.message_id, caption: `${name}${msg.from.username ? ' @' + msg.from.username : ''} (ID: ${uid})${msg.caption ? '
' + msg.caption : ''}` }); }
  
  if (copied.ok) {
    ctx.waitUntil(env.NMDOOBOT.put(`map:${copied.result.message_id}`, uid, { expirationTtl: 30 * 24 * 3600 })); const now = Date.now(); if (false) { // profile card removed let prof = { count: 0, first: now, last: now }; try { prof = JSON.parse(await env.NMDOOBOT.get(`profile:${uid}`)) || prof; } catch (e) {} prof.count++; prof.last = now; if (!prof.first) prof.first = now; await env.NMDOOBOT.put(`profile:${uid}`, JSON.stringify(prof)); const card = await send(env, admin, `<b>👤 ${esc(name)}</b>${msg.from.username ? ' @' + esc(msg.from.username) : ''}
🆔 <code>${uid}</code>
💬 消息数：${prof.count}
🕐 首次：${new Date(prof.first).toISOString()}
🕐 最近：${new Date(prof.last).toISOString()}`, { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '查看用户', url: msg.from.username ? 'https://t.me/' + msg.from.username : 'tg://user?id=' + uid }, { text: '复制 UID', copy_text: { text: uid } }], [{ text: '🚫 屏蔽', callback_data: 'block:' + uid }, { text: '✅ 解除', callback_data: 'unblock:' + uid }]] } }); if (card.ok) await env.NMDOOBOT.put(`map:${card.result.message_id}`, uid, { expirationTtl: 30 * 24 * 3600 });
    
  } else {
    await send(env, uid, '发送失败，请稍后再试。');
  }
  return json({ ok: true });
}
// Deployed via Cloudflare Workers Builds to nmdoobot.
