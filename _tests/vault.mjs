// Run with Node.js 22+ from the project root. Use synthetic, in-memory records only.
import {readFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {runInNewContext} from 'node:vm';

const editor = readFileSync('_tools/encrypt.html','utf8').replaceAll('\r\n','\n');
const script = editor.split('<script>')[1].split('</script>')[0];
const reader = readFileSync('assets/vault/vault.js','utf8');
const hash = createHash('sha256').update(script).digest('base64');
assert.ok(editor.includes("script-src 'sha256-"+hash+"'"), 'Update the local HTML CSP after script edits');
const api = {crypto, URL, TextEncoder, TextDecoder, btoa, atob};
function load(source, boundary, fn) {
  const body = source.split(boundary)[0];
  return runInNewContext(body + 'return '+fn+';})();',api);
}
const generate = load(script, 'const $ = id', 'generate');
const decode = load(script, 'const $ = id', 'decode');
const extract = load(script, 'const $ = id', 'extract');
const openRow = load(reader, 'const $ = q', 'openRow');
const parseSite = load(reader, 'const $ = q', 'parseSite');
for (const url of ['http://192.0.2.1:8080/app?q=1#login','http://intranet/','http://[::1]:8080/','https://example.org/'])
  assert.equal(parseSite(url).href,url);
assert.equal(parseSite('HTTP://example.org').protocol,'http:');
for (const url of ['example.org','//example.org','oa:8443/login','192.0.2.1:8080/app?q=1#login',
  'intranet','[::1]:8443/app','例子.测试/登录','example.org/path?next=http://other.example/'])
  assert.equal(parseSite(url).href,new URL('https://' + url.replace(/^\/\//,'')).href);
for (const url of ['http://','http:///app','http://example.org:99999','ftp://example.org',
  '',null,'./login','../login','/login','///example.org','?query','#login','example.org:abc','example.org:99999',
  'user:pw@example.org','mailto:user@example.org','file:///tmp/test','https:/example.org',
  'data:text/html,abc','javascript:void(0)','http://user:pw@example.org','https://user@example.org',
  'http://example.org\\@other.example','http://ex ample.org','http://exam\nple.org'])
  assert.throws(()=>parseSite(url));
const recordText = load(reader, 'const $ = q', 'recordText');
const secret = randomUUID();
const data = {name:'研究 # <&>',category:'办公',url:'https://example.org/test?a=1&b=2'};
const account = ' demo + 中文 ', pw = ' 🎉 &<> "x"\t ';
const token = await generate(account,pw,secret);
const row = {...data, credentials:token};
for (const part of [account,pw,secret,...Object.values(data)]) assert.ok(!token.includes(part));
assert.notEqual(token,await generate(account,pw,secret));
assert.deepEqual(JSON.parse(JSON.stringify((await decode(token,secret)).payload)), {user:account,password:pw});
for (const val of [token, '"'+token+'"', '  credentials: "'+token+'"', '- name: abc\n  credentials: '+token])
  assert.equal(extract(val),token);
assert.throws(()=>extract(token+'\n'+token));
assert.throws(()=>extract('ENC[abc'));
const opened = await openRow(row,secret);
const expected = '名称：'+data.name+'\n网址：'+data.url+'\n账号：'+account+'\n密码：'+pw;
assert.equal(recordText(opened),expected);
const missing = await openRow({credentials:token},secret);
assert.equal(recordText(missing).split('\n')[1], '网址：');
const custom = await openRow({...row,url:'http://example.org:8080/办事?x=1&y=2#section'},secret);
assert.equal(recordText(custom).split('\n')[1], '网址：http://example.org:8080/办事?x=1&y=2#section');
assert.equal(custom.canOpen,true);
assert.equal(custom.site.href,encodeURI(custom.url));
const bare = await openRow({...row,url:'oa.example.org:8443/登录?x=1#top'},secret);
assert.equal(bare.canOpen,true);
assert.equal(bare.site.href,encodeURI('https://' + bare.url));
assert.equal(recordText(bare).split('\n')[1], '网址：oa.example.org:8443/登录?x=1#top');
assert.equal(opened.name,data.name);
assert.equal(opened.user,account);
assert.equal(opened.password,pw);
assert.equal(opened.category,data.category);
assert.equal(opened.site.href,data.url);
assert.ok(token.includes(opened.locator) && opened.locator.length === 12);
const changed = await openRow({...row,name:'新名称',url:'https://new.example/',category:'测试'},secret);
assert.equal(changed.name,'新名称');
assert.equal(changed.category,'测试');
assert.ok(changed.canOpen && changed.site.host==='new.example');
assert.equal((await openRow({...row,url:'javascript:void(0)'},secret)).canOpen,false);
await assert.rejects(openRow(row,randomUUID()));
await assert.rejects(decode(token.replace('v2.','v1.'),secret));
const parts = token.split('.');
parts[3] = (parts[3].startsWith('a')?'b':'a')+parts[3].slice(1);
await assert.rejects(openRow({...row,credentials:parts.join('.')},secret));
await assert.rejects(generate(account,pw,'short'));
await assert.rejects(openRow({credentials:'invalid'},secret));

// Independently synthesize records from both v1 modes using Node's crypto API.
const {createCipheriv, pbkdf2Sync, randomBytes} = await import('node:crypto');
for (const conceal of [true,false]) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',pbkdf2Sync(secret,salt,600000,32,'sha256'),iv);
  cipher.setAAD(Buffer.from('InTron/credentials/v1'));
  const payload = {user:account,password:pw,origin:'https://example.org'};
  if (conceal) payload.site=data;
  const bytes = Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final(),cipher.getAuthTag()]);
  const credentials = 'ENC[v1.'+[salt,iv,bytes].map(b=>b.toString('base64')).join('.')+']';
  const old = conceal ? {credentials} : {...data,credentials};
  const item = await openRow(old,secret);
  assert.equal(recordText(item),expected);
  assert.ok(item.canOpen && item.name===data.name && item.password===pw);
  if (!conceal) assert.equal((await openRow({...old,url:'https://other.example/'},secret)).canOpen,false);
  if (!conceal) assert.equal((await openRow({...old,url:'http://example.org/'},secret)).canOpen,false);
  const decoded = (await decode(credentials,secret)).payload;
  const replacement = await generate(decoded.user,'new-'+decoded.password,secret);
  assert.equal((await openRow({...data,credentials:replacement},secret)).password,'new-'+pw);
}
console.log('Vault v2, v1 compatibility, editable metadata, CSP and authenticated round trips passed.');
