'use strict';
(() => {
function parseSite(value) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f\u007f]/.test(value))
    throw Error('网址格式不正确');
  // Treat a bare host (including host:port) as HTTPS, never as a relative path.
  const prefix = value.match(/^(?:https?:)?\/\//i)?.[0] ?? '';
  const rest = value.slice(prefix.length);
  const authority = rest.split(/[/?#]/, 1)[0];
  if (authority === '.' || authority === '..' || !/^(?:\[[^\]]+\]|[^:@]+)(?::\d+)?$/.test(authority))
    throw Error('请填写域名、IP 地址或 HTTP(S) 网址');
  const target = !prefix || prefix === '//' ? 'https://' + rest : value;
  let site;
  try { site = new URL(target); } catch { throw Error('网址格式不正确'); }
  if (site.username || site.password) throw Error('网址中不能包含账号或密码');
  return site;
}
const utf8 = new TextEncoder();
async function keyFor(master, salt, usage) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(master),
    'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000
  }, material, {name: 'AES-GCM', length: 256}, false, [usage]);
}
function aad(version) {
  return utf8.encode('InTron/credentials/' + version);
}
async function decode(value, master) {
  const match = typeof value === 'string' && value.length < 65536 &&
    /^ENC\[(v[12])\.([A-Za-z0-9+/]{22}==)\.([A-Za-z0-9+/]{16})\.([A-Za-z0-9+/]+={0,2})\]$/.exec(value);
  if (!match) throw Error('密文格式不正确，请复制完整的 ENC[…]。');
  const [salt, iv, ciphertext] = match.slice(2).map(part =>
    Uint8Array.from(atob(part), c => c.charCodeAt(0)));
  const key = await keyFor(master, salt, 'decrypt');
  const plain = await crypto.subtle.decrypt(
    {name: 'AES-GCM', iv, additionalData: aad(match[1])}, key, ciphertext);
  const payload = JSON.parse(new TextDecoder().decode(plain));
  if (![payload.user,payload.password].every(v => typeof v === 'string' && v.length))
    throw Error('密文中缺少账号或网站密码。');
  return {payload, version: match[1], locator: match[2].slice(0,12)};
}

async function openRow(row, master) {
  const {payload, version, locator} = await decode(row?.credentials, master);
  const meta = version === 'v1' && payload.site ? payload.site : row;
  const {user,password} = payload;
  let site = null;
  try { site = parseSite(meta.url); } catch { /* Keep credentials readable without a valid link. */ }
  const name = String(meta.name ?? '').trim() || site?.host || '未命名网站';
  const category = String(meta.category ?? '').trim() || '未分类';
  // v1 bound a site's origin. v2 metadata is intentionally editable and public.
  const canOpen = !!site && (version === 'v2' || site.origin === payload.origin);
  // Copy the configured text, including its path and query, without changing navigation rules.
  const url = typeof meta.url === 'string' ? meta.url.trim() : '';
  return {name, site, url, category, user, password, locator, canOpen};
}

function recordText({name, url, user, password}) {
  return ['名称：'+name, '网址：'+url, '账号：'+user, '密码：'+password].join('\n');
}

const $ = q => document.querySelector(q);
const paths={
hash:'<path d="M5 9h15M4 15h15M11 4 8 20M17 4l-3 16"/>',
lock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
shield:'<path d="m12 2 8 3v7c0 4-4 8-8 10-4-2-8-6-8-10V5Z"/><path d="m8.5 12 2.3 2.3 4.7-5"/>',
search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
copy:'<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M15 5V4.5A1.5 1.5 0 0 0 13.5 3h-9A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H5"/>',
eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
hide:'<path d="M3 3l18 18M10 5h2c6.4 0 10 7 10 7l-3 4M6 7c-2.4 2-4 5-4 5s3.6 7 10 7q2 0 4-1M9 10a3 3 0 0 0 4 5"/>',
open:'<path d="M14 3h7v7M21 3l-10 10M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
check:'<path d="m5 12 5 5L20 7"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'};
function icon(n){return '<svg aria-hidden="true" viewBox="0 0 24 24">'+paths[n]+'</svg>'}
$('#tag').insertAdjacentHTML('afterbegin',icon('shield'));$('#lock').insertAdjacentHTML('afterbegin',icon('lock'));$('.search').insertAdjacentHTML('afterbegin',icon('search'));$('.note').insertAdjacentHTML('afterbegin',icon('clock'));$('.panel .logo').innerHTML=icon('lock');
const pictures=[
'<rect x="2" y="5" width="28" height="22" rx="5"/><path fill="#fff" opacity=".28" d="M3 7h26L16 20Z"/><path d="m4 9 12 9 12-9" stroke="#fff" stroke-width="2.4" fill="none"/>',
'<rect x="3" y="3" width="12" height="12" rx="3"/><rect opacity=".64" x="17" y="3" width="12" height="12" rx="3"/><rect opacity=".64" x="3" y="17" width="12" height="12" rx="3"/><rect x="17" y="17" width="12" height="12" rx="3"/>',
'<path d="M5 8 22 3q3-1 3 3v5H5Z" opacity=".58"/><rect x="2" y="8" width="28" height="20" rx="5"/><path fill="white" d="M30 14h-7a4 4 0 0 0 0 8h7Z"/><circle cx="24" cy="18" r="1.6"/>',
'<path d="M1 13 16 4l15 9-15 9Z"/><path d="M7 19v5q9 7 18 0v-5l-9 5Z" opacity=".7"/><path d="M29 13v10" stroke="currentColor" stroke-width="2"/>',
'<path d="M12 4h15c0 13-4 22-15 22C-1 25 1 4 12 4Z"/><path d="M6 29q4-14 15-18M13 18l1-6m-4 10 8-1" stroke="#fff" stroke-width="2" fill="none"/>',
'<rect x="4" y="2" width="24" height="28" rx="4"/><path d="M10 10h12m-12 6h12m-12 6h7" stroke="white" stroke-width="2.3"/>',
'<path d="M16 2a14 14 0 0 0-4 27c.7.1 1-.3 1-.7v-3.7c-4.5 1-5-2-5-2.1-.6-1.5-2-2-2-2.4 2-.5 2.7 1 3.5 1.6 1 1.1 2.6.7 3.5.3.1-.7.5-1.3 1-1.7-4.1-.4-7.4-1.9-7.4-7a6.5 6.5 0 0 1 1.9-4.5c-.2-.8-.6-2.5.2-4.2 1.7-.1 3.7 1.1 4.6 1.8q3-.9 6 0c1.7-1.2 3.4-1.9 4.5-1.8.7 1.5.5 3.3.2 4.2a6.3 6.3 0 0 1 1.7 4.5c0 5.1-3.1 6.6-7.3 7 .8.6 1.2 1.6 1.2 3v5c0 .6.5.8 1.1.7A14 14 0 0 0 16 2Z"/>',
'<path d="M29 14H15v5h8v3q-3 4-8 3a9 9 0 1 1 6-16l4-4A14 14 0 1 0 29 21Z"/>',
'<path d="M2 22q0-6 6-7a9 9 0 0 1 18-1q5 1 5 8Z"/><path opacity=".65" d="M1 24h30v3H1Z"/>'];
const query = $('#query'), code = $('.code'), button = $('#unlock');
let records = [], items = [], current = null, generation = 0;
let lockTimer, tipTimer, deadline = 0;
const visible = new Map();
function tip(text) {
  clearTimeout(tipTimer);
  $('#toast').textContent = text;
  $('#toast').hidden = false;
  tipTimer = setTimeout(() => $('#toast').hidden = true, 2200);
}
function action(label, svg) {
  return '<button class="icon" title="'+label+'" aria-label="'+label+'">'+icon(svg)+'</button>';
}
function mask(b) {
  clearTimeout(visible.get(b));
  visible.delete(b);
  b.classList.remove('on');
  b.innerHTML = icon('eye');
  b.title = '显示密码';
  b.setAttribute('aria-label', b.title);
  const field = b.closest('article').querySelector('.password');
  field.textContent = '••••••••';
  field.classList.add('dots');
}
function maskAll() { for (const b of visible.keys()) mask(b); }
function makeCard(item, index) {
  const {name, site, user, canOpen} = item;
  const hosts = ['mail.bgrimm.com','oa.bgrimm.cn','gsc.bgrimm.cn','scholar.google.com',
    'cn.overleaf.com','www.researchgate.net','github.com','gitee.com','dash.cloudflare.com'];
  const colors = ['#307bef','#7861df','#ed8d23','#3976d4','#18a370','#0ba3aa','#25344a','#df4655','#f28127'];
  const i = hosts.indexOf(site?.hostname);
  const color = colors[i < 0 ? index % colors.length : i];
  const card = document.createElement('article');
  card.dataset.i = index;
  // Only fixed UI markup is inserted as HTML. All YAML and decrypted strings use textContent.
  card.innerHTML = '<div class="caption"><div class="logo"></div><div><h2></h2><p></p></div></div>'+
    '<div class="row"><span class="label">账号</span><span class="value"></span><div class="controls">'+
    action('复制账号','copy')+'</div></div>'+
    '<div class="row"><span class="label">密码</span><span class="value password dots">••••••••</span>'+
    '<div class="controls">'+action('显示密码','eye')+action('复制密码','copy')+'</div></div>'+
    '<button type="button" class="copy-record" title="复制名称、网址、账号和明文密码">'+
    icon('copy')+'复制整条<span>含明文密码</span></button>';
  const logo = card.querySelector('.logo');
  logo.style.color = color;
  logo.style.backgroundColor = color+'16';
  if (i >= 0) logo.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true">'+pictures[i]+'</svg>';
  else { logo.textContent = Array.from(name)[0]; logo.classList.add('letter'); }
  card.querySelector('h2').textContent = name;
  card.querySelector('h2').title = name;
  const address = card.querySelector('p');
  const http = canOpen && site.protocol === 'http:';
  address.textContent = canOpen ? site.host : site ? '旧版地址已更改，跳转已停用' : '请配置有效网址';
  if (http) {
    const label = document.createElement('span');
    label.className = 'http-warning';
    label.textContent = 'HTTP 未加密';
    address.prepend(label);
  }
  card.querySelector('.value').textContent = user;
  const locate = document.createElement('button');
  locate.className = 'icon locator';
  locate.title = '复制配置定位码，在 YAML 中搜索';
  locate.setAttribute('aria-label',locate.title);
  locate.innerHTML = icon('hash');
  card.querySelector('.caption').append(locate);
  if (canOpen) {
    const link = document.createElement('a');
    link.href = site.href;
    link.className = 'open';
    link.title = '访问 '+site.host+(http ? '（HTTP 未加密）' : '');
    link.setAttribute('aria-label',link.title);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.innerHTML = icon('open');
    card.querySelector('.caption').append(link);
  }
  return card;
}
function render() {
  maskAll();
  const q = query.value.trim().toLowerCase();
  const matches = items.filter(x => [x.name,x.site?.host ?? '',x.user,x.category]
    .some(v => v.toLowerCase().includes(q)));
  const result = matches.filter(x => current === null || current === x.category);
  $('.tabs').querySelectorAll('button').forEach(b => {
    const group = b.dataset.category ?? null;
    b.setAttribute('aria-pressed',String(group === current));
    b.querySelector('span').textContent = matches.filter(x => group === null || group === x.category).length;
  });
  $('.empty').hidden = result.length > 0;
  $('#cards').replaceChildren(...result.map(x => makeCard(x,items.indexOf(x))));
}
function showVault() {
  $('.tabs').replaceChildren();
  for (const group of [null, ...new Set(items.map(x => x.category))]) {
    const b = document.createElement('button');
    b.textContent = group ?? '全部';
    if (group !== null) b.dataset.category = group;
    b.append(document.createElement('span'));
    b.onclick = () => { current = group; render(); };
    $('.tabs').append(b);
  }
  const missed = records.length - items.length;
  $('#notice').textContent = missed ? '有 '+missed+' 条记录无法解锁，请检查主密码和配置文件。' : '';
  $('#locked').hidden = true;
  $('#vault').hidden = $('#lock').hidden = false;
  render();
  resetTime();
}
query.oninput = render;
$('#reset').onclick = () => { current = null; query.value = ''; render(); query.focus(); };
async function copy(s){
 try{await navigator.clipboard.writeText(s);return true}catch{
 const ta=document.createElement('textarea');ta.value=s;ta.readOnly=true;ta.style.cssText='position:fixed;top:0;opacity:0';document.body.append(ta);ta.select();ta.setSelectionRange(0,s.length);try{return document.execCommand('copy')}catch{return false}finally{ta.remove()}
 }}
$('#cards').onclick = async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const card = b.closest('article'), data = items[Number(card.dataset.i)];
  if (!data || $('#vault').hidden) return;
  if (b.title === '隐藏密码') return mask(b);
  if (b.title === '显示密码') {
    const field = card.querySelector('.password');
    field.textContent = data.password;
    field.classList.remove('dots');
    b.innerHTML = icon('hide');
    b.classList.add('on');
    b.title = '隐藏密码';
    b.setAttribute('aria-label', b.title);
    visible.set(b,setTimeout(() => mask(b),15000));
    return;
  }
  if (b.classList.contains('locator')) {
    const ok = await copy(data.locator);
    if (b.isConnected) tip(ok ? '已复制定位码，可在 YAML 中查找' : '定位码 '+data.locator);
    return;
  }
  if (b.classList.contains('copy-record')) {
    const ok = await copy(recordText(data));
    if (b.isConnected) tip(ok ? '已复制整条，含明文密码' : '复制失败，请允许访问剪贴板');
    return;
  }
  const account = b.title === '复制账号';
  const ok = await copy(account ? data.user : data.password);
  if (!b.isConnected) return;
  if (ok) {
    tip(account ? '账号已复制' : '密码已复制');
    b.innerHTML = icon('check');
    setTimeout(() => b.innerHTML = icon('copy'),1400);
  } else tip('复制受限，请选中文字后复制');
};
function resetTime() {
  if ($('#vault').hidden) return;
  if (Date.now() >= deadline && deadline) return lock();
  deadline = Date.now()+300000;
  clearTimeout(lockTimer);
  lockTimer = setTimeout(lock,300000);
}
function lock() {
  ++generation;
  clearTimeout(lockTimer);
  deadline = 0;
  maskAll();
  items = [];
  current = null;
  query.value = code.value = '';
  $('#cards').replaceChildren();
  $('.tabs').replaceChildren();
  $('#vault').hidden = $('#lock').hidden = $('#error').hidden = $('#toast').hidden = true;
  $('#locked').hidden = false;
  code.disabled = button.disabled = false;
  button.textContent = '解锁密码本';
}
function error(message) {
  $('#error').textContent = message;
  $('#error').hidden = false;
}
async function unlock() {
  if (button.disabled || $('#entry').hidden || $('#locked').hidden) return;
  if (!code.value) return error('请输入主密码');
  const master = code.value, attempt = ++generation;
  code.value = '';
  code.disabled = button.disabled = true;
  $('#error').hidden = true;
  const opened = [];
  // Bound concurrent work on phones. A broken entry cannot hide all other records.
  for (let i=0; i<records.length; i+=2) {
    button.textContent = '正在解锁 '+Math.min(i+2,records.length)+' / '+records.length;
    const batch = await Promise.allSettled(records.slice(i,i+2).map(r => openRow(r,master)));
    if (generation !== attempt) return;
    for (const entry of batch) if (entry.status === 'fulfilled') opened.push(entry.value);
  }
  code.disabled = button.disabled = false;
  button.textContent = '解锁密码本';
  if (!opened.length) {
    error('主密码不正确或配置损坏，请检查后重试');
    code.focus();
    return;
  }
  items = opened;
  showVault();
}
$('#lock').onclick = lock;
button.onclick = unlock;
code.oninput = () => $('#error').hidden = true;
document.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (!$('#locked').hidden) {
    if (e.key === 'Enter' && e.target === code) unlock();
    return;
  }
  if (e.key === '/' && e.target !== query && !e.metaKey && !e.ctrlKey) {
    e.preventDefault(); query.focus();
  }
  if (e.key === 'Escape') {
    if (query.value) { query.value = ''; render(); }
    else lock();
  }
});
for (const event of ['keydown','pointerdown','touchstart','wheel','input'])
  document.addEventListener(event,resetTime,{passive:true,capture:true});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) maskAll();
  if (deadline && Date.now() >= deadline) lock();
});
window.addEventListener('pagehide',lock);
window.addEventListener('pageshow',e => { if (e.persisted) lock(); });
function init() {
  const message = $('#message');
  $('#home').hidden = false;
  if (!window.isSecureContext || !window.crypto?.subtle || window.top !== window.self) {
    message.textContent = '请在独立的 HTTPS 页面中打开密码本。';
    return;
  }
  try {
    records = JSON.parse($('#records').textContent || 'null') ?? [];
    if (!Array.isArray(records)) throw Error();
  } catch {
    message.textContent = '配置格式错误，请检查 passwords.yml 列表。';
    return;
  }
  if (!records.length) {
    message.textContent = '还没有保存账号。请先用离线加密页生成第一条配置。';
    return;
  }
  message.textContent = '输入主密码，查看你的账号和密码';
  $('#entry').hidden = false;
  $('#home').hidden = true;
}
init();
})();
