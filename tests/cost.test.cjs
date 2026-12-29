'use strict';
// A local regression check, not an account or complete security audit.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const prefix = 'plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/';

function inventory() {
  // Use the intended distribution set in a checkout, every file in an extracted build.
  if (fs.existsSync(path.join(root, '.git'))) {
    const tracked = execFileSync('git', ['-c','core.excludesFile='+(process.platform==='win32'?'NUL':'/dev/null'),
      'ls-files','--cached','--others','--exclude-standard','-z'], {cwd:root, encoding:'utf8'}).split('\0').filter(Boolean);
    // Only omit a missing pre-rename path when its replacement is checked below.
    const former='plugins/ppt-slides-designer-tone/skills/'+'ppt-slides-designer-tone/';
    return tracked.filter(name=>{
      if (!name.startsWith(former) || !tracked.includes(prefix+name.slice(former.length))) return true;
      return !!fs.lstatSync(path.join(root,name),{throwIfNoEntry:false});
    });
  }
  const names = [];
  function visit(folder) {
    for (const ent of fs.readdirSync(folder, {withFileTypes:true})) {
      const full = path.join(folder, ent.name);
      assert(!ent.isSymbolicLink(), 'Links require review');
      if (ent.isDirectory()) visit(full);
      else names.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  visit(root);
  return names;
}

function checkPath(name) {
  assert(!/(^|\/)(\.github\/workflows|\.circleci|\.gitlab-ci\.yml|\.gitattributes|\.lfsconfig|\.gitmodules|\.env|vercel\.json|netlify\.toml|wrangler\.toml|Dockerfile|node_modules)(?:\/|$|\.)/i.test(name), 'Review infrastructure or billing configuration');
  assert(!/\.(onnx|safetensors|gguf|tflite|ckpt|bin|pt|pth|h5|mp4|webm|zip|tar|gz|wasm|tf|tfvars)$/i.test(name),'Keep model files, private media, infrastructure and archives out');
}

function checkText(name, body) {
  assert(!/^version https:\/\/git-lfs\.github\.com\/spec\/v1\s/m.test(body), 'Review LFS pointer');
  if (!name.startsWith('plugins/')) return;
  assert(!/(?:authorization\s*[:=]|bearer\s+[A-Za-z0-9_-]{12}|(?:api[_-]?key|access[_-]?token|client[_-]?secret)\s*["']?\s*[:=]|process\.env|os\.(?:getenv|environ))/i.test(body), 'Review credential access');
  if (!/\.(?:py|c?js|mjs|html|css)$/i.test(name)) return;
  if (name === prefix+'scripts/research.py') {
    // Pin the only public web helper. Recheck scope, credentials and billing before updating this digest.
    const digest=require('node:crypto').createHash('sha256').update(body.replace(/\r\n/g,'\n')).digest('hex');
    assert.equal(digest,'ea2fbdb6c32ab7a8c8e452c8fcc4708faeb75f571c50fff5828b06bbbbcce9d2','Review changes to the public web helper');
    assert.match(body,/con\.request\("GET", u\.path,/);
    assert.equal((body.match(/\.request\s*\(/g)||[]).length, 1);
    assert.doesNotMatch(body, /['"](?:POST|PUT|PATCH|DELETE)['"]|(?:openai|anthropic|stripe|boto3|huggingface_hub)\b/i);
    return;
  }
  assert.doesNotMatch(body, /\b(?:XMLHttpRequest|WebSocket|EventSource|WebTransport|sendBeacon|importScripts|child_process|subprocess|socket|urllib\.request|http\.client|requests\.(?:get|post)|openai|anthropic|boto3|stripe|huggingface_hub)\b|\bfetch\s*\(|\b(?:require|import)\s*\(\s*['"](?:node:)?(?:http|https|net|tls|dns|axios|undici)['"]/i);
  if (/\.(?:c?js|mjs)$/i.test(name)) {
    // No external JS imports are needed by the portable runtime.
    assert.doesNotMatch(body,/\b(?:from\s*|import\s*|(?:require|import)\s*\(\s*)["'\x60](?!\.{1,2}\/)/);
  }
  if (name.endsWith('.html')) {
    const policy = body.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i)?.[1];
    assert(policy, 'Require a local content security policy');
    const rules = policy.split(';').map(s => s.trim());
    for (const directive of ["default-src 'none'","connect-src 'none'","form-action 'none'","script-src 'self'","base-uri 'none'"]) {
      assert.deepEqual(rules.filter(r=>r.split(' ')[0]===directive.split(' ')[0]),[directive]);
    }
    assert.doesNotMatch(policy, /https?:|wss?:|\*/i);
  }
}

test('release inventory has no known funding, model distribution or runtime network additions',()=>{
  const names = inventory();
  for (const file of ['studio/director.js','studio/coach.js','scripts/section-agent.cjs','references/section-agent.md']) {
    assert(names.includes(prefix+file), 'Section planner file missing');
  }
  for (const rel of ['scripts/html_deck.py','studio/index.html','studio/evidence.js','studio/answers.js','studio/events.js','studio/alignment.js','studio/metrics.js','studio/qualifiers.js','scripts/research.py','SKILL.md']) {
    assert(names.includes(prefix+rel), 'Required runtime file missing');
  }
  for (const name of names) {
    checkPath(name);
    const src = path.resolve(root,name);
    assert(src.startsWith(root+path.sep) && fs.realpathSync(src)===src, 'Release file must be local');
    const stat = fs.lstatSync(src);
    assert(stat.isFile() && stat.size < 5*1024*1024, 'Large or linked release file requires review');
    checkText(name,fs.readFileSync(src,'utf8'));
  }
  // These infrastructure paths can be hidden by a checkout's ignore rules.
  for (const rel of ['.github/workflows','.gitattributes','.lfsconfig','.gitmodules','.gitlab-ci.yml','.circleci']) {
    assert(!fs.existsSync(path.join(root,rel)), 'Review local automation, LFS and submodule settings');
  }
});
test('cost checks reject synthetic network, credentials, model, automation and LFS additions',()=>{
  for (const name of ['.github/workflows/build.yml','file.safetensors','file.onnx','file.gguf','.lfsconfig','.env','folder/file.mp4']) assert.throws(()=>checkPath(name));
  for (const text of ['fetch(url)','new WebSocket(target)','process.env.KEY','api_key = value','version https://git-lfs.github.com/spec/v1\n']) {
    assert.throws(()=>checkText(prefix+'studio/change.js',text));
  }
  const html=fs.readFileSync(path.join(root,prefix,'studio/index.html'),'utf8');
  assert.throws(()=>checkText(prefix+'studio/index.html',html.replace("connect-src 'none'","connect-src *")));
});
test('private configuration variants require review',()=>{
  for(const name of ['.env.local','tools/.env.production']) assert.throws(()=>checkPath(name));
});
test('network imports require review',()=>{
  for(const src of ["import https from 'node:https'", "import 'axios'", "export * from 'undici'"])
    assert.throws(()=>checkText(prefix+'studio/change.js',src));
});
test('public research transport changes require manual reapproval',()=>{
  const rel=prefix+'scripts/research.py';
  const script=fs.readFileSync(path.join(root,rel),'utf8');
  assert.throws(()=>checkText(rel,script+'\nimport requests\nrequests.get(endpoint)'));
});
