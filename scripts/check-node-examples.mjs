// Compile and run the actual guide snippets against pinned predev-api. All HTTP
// is mocked; this command never authenticates or submits work to pre.dev.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import ts from 'typescript';

const guides = ['architect-agent/sdks/overview', 'browser-agents/quickstart', 'api-reference/quickstart', 'sovereign/setup'];
const sources = new Map();
for (const guide of guides) {
  const text = await fs.readFile(`${guide}.mdx`, 'utf8');
  const blocks = [...text.matchAll(/```typescript[^\n]*\n([\s\S]*?)\n\s*```/g)];
  assert.ok(blocks.length, `No TypeScript examples in ${guide}`);
  sources.set(path.resolve(`__doc_examples/${guide.replaceAll('/', '_')}.ts`), blocks.map(m => m[1]).join('\n'));
}
// The SDK sample on each endpoint page (x-codeSamples in the OpenAPI file): each one compiles and runs on its own.
const openapi = JSON.parse(await fs.readFile('api-reference/openapi.json', 'utf8'));
let endpointSamples = 0;
for (const [url, methods] of Object.entries(openapi.paths)) {
  for (const [method, operation] of Object.entries(methods)) {
    for (const sample of operation['x-codeSamples'] ?? []) {
      if (sample.lang !== 'TypeScript') continue;
      sources.set(path.resolve(`__doc_examples/openapi_${method}_${url.replace(/[^a-z]+/gi, '_')}.ts`), sample.source);
      endpointSamples++;
    }
  }
}
assert.ok(endpointSamples >= 16, `Only ${endpointSamples} TypeScript endpoint samples`);
const options = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, skipLibCheck: true, types: ['node'] };
const host = ts.createCompilerHost(options);
const originalRead = host.readFile.bind(host);
host.readFile = file => sources.get(file) ?? originalRead(file);
const originalExists = host.fileExists.bind(host);
host.fileExists = file => sources.has(file) || originalExists(file);
const program = ts.createProgram([...sources.keys()], options, host);
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {getCurrentDirectory:()=>process.cwd(),getCanonicalFileName:f=>f,getNewLine:()=> '\n'}));
const id = '507f1f77bcf86cd799439011';
const spec = {_id:id,status:'completed',codingAgentSpecMarkdown:'# Example plan'};
const batch = {id,status:'completed',total:1,completed:1,results:[{status:'SUCCESS',data:{heading:'Example Domains'},creditsUsed:0.1}],totalCreditsUsed:0.1};
const json = value => new Response(JSON.stringify(value), {headers:{'Content-Type':'application/json'}});
let calls = 0;
let uploads = 0;
let streams = 0;
const agentCalls = [];
const privateCalls = [];
const agentProject = {projectId:id,sessionId:'507f1f77bcf86cd799439012'};
const agentEvents = [
  ['cursor', {cursor:'c1'}],
  ['status', {state:'running',agentStatus:'Planning',runTitle:null}],
  ['message.delta', {messageId:id,delta:'Planning the habit tracker. '}],
  ['tool', {messageId:id,tool:'write_file',toolId:'t1',text:'Using tool: write_file',completed:false}],
  ['message', {messageId:id,role:'assistant',content:'Plan ready.',completed:true}],
  ['done', {state:'idle'}],
];
const agentStatus = {projectId:id,sessionId:agentProject.sessionId,state:'idle',agentStatus:null,runTitle:null,chatMode:'auto',progress:{percent:40,done:2,total:5,left:3,ready:1},summary:'2 of 5 built',features:[{id:'f1',name:'Sign in',status:'works',statusText:'Works',doneStories:2,totalStories:2}],creditsUsed:12.5};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  calls++;
  const parsed = new URL(url);
  if (parsed.origin === 'https://predev.internal.yourcompany.com') {
    assert.equal(options.method, 'POST');
    assert.equal(parsed.pathname, '/agent/projects');
    privateCalls.push(parsed.pathname);
  } else {
    assert.equal(parsed.origin, 'https://api.pre.dev');
  }
  assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer docs-test-key');
  if (parsed.pathname.startsWith('/agent/projects')) {
    const route = parsed.pathname.replace(id, ':id');
    agentCalls.push(`${options.method || 'GET'} ${route}`);
    const body = options.body ? JSON.parse(options.body) : undefined;
    if (route === '/agent/projects') { assert.ok(body.prompt); return json(agentProject); }
    if (route === '/agent/projects/:id/messages') { assert.ok(body.message); return json({sessionId:agentProject.sessionId}); }
    if (route === '/agent/projects/:id/build') { assert.equal(typeof body.all, 'boolean'); return json({sessionId:agentProject.sessionId,kind:body.all ? 'all' : 'next'}); }
    if (route === '/agent/projects/:id/stop') return json({stopped:true,message:''});
    if (route === '/agent/projects/:id/status') return json(agentStatus);
    if (route === '/agent/projects/:id/events') {
      assert.equal(new Headers(options.headers).get('Accept'), 'text/event-stream');
      return new Response(': ping\n\n' + agentEvents.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(''), {headers:{'Content-Type':'text/event-stream'}});
    }
    throw new Error(`Unmocked agent request: ${route}`);
  }
  if (options.method === 'POST') {
    if (options.body instanceof FormData) {
      const file = options.body.get('file');
      assert.equal(file.type, 'application/pdf');
      assert.equal(options.body.get('async'), 'true');
      assert.ok(Array.isArray(JSON.parse(options.body.get('docURLs'))));
      uploads++;
      return json({specId:id,status:'pending'});
    }
    const body = JSON.parse(options.body);
    if (parsed.pathname === '/fast-spec' || parsed.pathname === '/deep-spec') {
      assert.ok(body.input);
      return json(body.async ? {specId:id,status:'pending'} : spec);
    }
    assert.equal(parsed.pathname, '/browser-agent');
    assert.equal(body.tasks[0].url, 'https://www.iana.org/help/example-domains');
    assert.ok(body.tasks[0].output.required.includes('heading'));
    if (body.stream) {
      streams++;
      return new Response(`event: task_event\ndata: ${JSON.stringify({taskIndex:0,type:'navigation',timestamp:1})}\n\nevent: done\ndata: ${JSON.stringify(batch)}\n\n`, {headers:{'Content-Type':'text/event-stream'}});
    }
    return json(body.async ? {id,status:'processing'} : batch);
  }
  if (parsed.pathname.startsWith('/spec-status/')) return json(spec);
  if (parsed.pathname === '/list-specs' || parsed.pathname === '/find-specs') return json({specs:[spec],total:1,hasMore:false});
  if (parsed.pathname === '/credits-balance') return json({success:true,creditsRemaining:42.5});
  if (parsed.pathname === '/browser-agent-status') return json({total:0,cap:25});
  if (parsed.pathname === '/list-browser-agents') return json({batches:[batch],total:1,hasMore:false});
  if (parsed.pathname.startsWith('/browser-agent/')) return json(batch);
  throw new Error(`Unmocked SDK request: ${url}`);
};
// Use a synthetic key, never a developer credential.
process.env.PREDEV_API_KEY = 'docs-test-key';
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'predev-docs-examples-'));
const pdf = path.join(temporary, 'requirements.pdf');
await fs.writeFile(pdf, '%PDF-1.4\nExample fixture\n');
try {
  for (const [file, source] of sources) {
    const code = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText
      .replaceAll("'predev-api'", JSON.stringify(import.meta.resolve('predev-api')))
      .replaceAll("'requirements.pdf'", JSON.stringify(pdf));
    await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#${encodeURIComponent(file)}`);
  }
  assert.equal(uploads, 1);
  assert.equal(streams, 1);
  assert.deepEqual(privateCalls, ['/agent/projects']);
  // The agent walkthrough: create, two streams, build next, status, send, stop, and the error example's build.
  for (const call of ['POST /agent/projects', 'GET /agent/projects/:id/events', 'POST /agent/projects/:id/build', 'GET /agent/projects/:id/status', 'POST /agent/projects/:id/messages', 'POST /agent/projects/:id/stop']) {
    assert.ok(agentCalls.includes(call), `agent example never called ${call}`);
  }
  assert.ok(calls >= 10);
  console.log(`Node guide checks passed: ${sources.size - endpointSamples} compiled guides, ${endpointSamples} endpoint samples, ${calls} mocked requests (${agentCalls.length} agent), multipart MIME and SSE verified`);
} finally {
  globalThis.fetch = realFetch;
  await fs.rm(temporary, {recursive:true,force:true});
}
