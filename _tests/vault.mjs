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
const openRow = load(reader, 'const $ = q', 'openRow');
const secret = randomUUID();
const data = {
  name: '测试 # : <&>', user: 'user + 中文', password: ' 🎉 &<> "x"\t ',
  url: 'https://example.org/path?a=1&b=2', category: '研究'
};
function parse(text) {
  return Object.fromEntries(text.trimEnd().split('\n').map(line => {
    const [,key,value] = /^[- ] (\w+): (.+)$/.exec(line);
    return [key,JSON.parse(value)];
  }));
}
for (const hidden of [false,true]) {
  const yaml = await generate(data, secret, hidden);
  for (const part of [data.user, data.password.trim(),secret]) assert.ok(!yaml.includes(part));
  assert.equal(yaml.includes(data.url),!hidden);
  const row = parse(yaml);
  assert.notEqual(row.credentials,parse(await generate(data,secret,hidden)).credentials);
  const value = await openRow(row, secret);
  assert.equal(value.user,data.user);
  assert.equal(value.password,data.password);
  assert.equal(value.site.href,data.url);
  assert.equal(value.name,data.name);
  assert.equal(value.category,data.category);
  assert.ok(yaml.includes(value.locator) && value.locator.length === 12);
  assert.equal(value.verified,true);
  await assert.rejects(openRow(row,randomUUID()));
  const pieces = row.credentials.split('.');
  pieces[3] = (pieces[3].startsWith('a')?'b':'a')+pieces[3].slice(1);
  await assert.rejects(openRow({...row,credentials:pieces.join('.')},secret));
  if (!hidden) assert.equal((await openRow({...row,url:'https://other.example/'},secret)).verified,false);
}
await assert.rejects(generate(data,'short',true));
await assert.rejects(generate({...data,url:'javascript:void(0)'},secret,true));
await assert.rejects(openRow({credentials:'invalid'},secret));
console.log('Vault round trip, randomized encryption, authentication, URLs and CSP passed');
