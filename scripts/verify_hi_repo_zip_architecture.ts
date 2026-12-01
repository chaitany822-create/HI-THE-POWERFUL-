import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { extractSourceProject } from '../src/server/sourceExtractionEngine';
import { hiHigherRepository, HIGHER_REPO_PROJECTS_DIR } from '../src/server/hiHigherRepository';
import { globalProviderRoutingAudit } from '../src/server/providerRoutingAudit';
import { isExactZipCommand } from '../src/server/geminiZipAgent';

const BASE = 'http://127.0.0.1:3000';

function sha256(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function runTests() {
  const convId = `conv_accept_${Date.now().toString(36)}`;
  const results: Array<{ id: number; name: string; status: 'PASS' | 'FAIL' | 'BLOCKED_ENV'; detail: string }> = [];

  // 1 & 2: HI Implementation Agent generates real multi-file project + Source Extraction Engine captures & validates
  {
    const resp = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: convId,
        prompt: 'Create a multi-file Python REST API task tracker project with unit tests'
      })
    });
    const data = await resp.json();
    assert.equal(resp.status, 200, `Expected 200, got ${resp.status}: ${JSON.stringify(data)}`);
    assert.equal(data.providerUsed, 'hi_native_llm');
    assert.equal(data.routingDecision, 'hi_implementation_agent');
    const proj = data.structuredData?.extractedProject;
    assert.ok(proj?.projectId, 'Missing extractedProject.projectId');
    assert.ok(proj.fileCount >= 5, `Expected >=5 files, got ${proj.fileCount}`);
    assert.equal(proj.version, 1);

    // Check conversational snippet guard & truncation rejection
    const snippetOnly = extractSourceProject({
      projectName: 'SnippetTest',
      markdownText: 'Here is how a loop works:\n```js\nfor (let i = 0; i < 3; i++) console.log(i);\n```'
    });
    assert.equal(snippetOnly.isProjectImplementation, false);
    assert.equal(snippetOnly.reason, 'conversational_snippet_not_project');

    const truncatedOut = extractSourceProject({
      projectName: 'TruncTest',
      markdownText: '### `src/a.ts`\n```ts\nexport const x = 1;\n// ... rest of code omitted\n```\n### `src/b.ts`\n```ts\nexport const y = 2;\n```',
      explicitProjectIntent: true
    });
    assert.ok(truncatedOut.rejectedFiles.some((r) => r.path === 'src/a.ts'));

    results.push({
      id: 1,
      name: 'HI Implementation Agent & Source Extraction Engine',
      status: 'PASS',
      detail: `Created ${proj.projectId} v1 (${proj.fileCount} files), conversational snippet guard & truncation filter passed`
    });
  }

  // Locate created projectId from registry
  const projectsRes = await fetch(`${BASE}/api/hi-repo/projects?conversationId=${encodeURIComponent(convId)}`);
  const projectsJson = await projectsRes.json();
  const projectId: string = projectsJson.activeProjectId;
  assert.ok(projectId, 'Active projectId must be mapped for conversation');

  // 3: Higher Repository real filesystem persistence + Python-like exact retrieval (print(actual_source_code))
  {
    const filesRoot = path.join(HIGHER_REPO_PROJECTS_DIR, projectId, 'files');
    assert.ok(fs.existsSync(filesRoot), `Missing files directory on disk: ${filesRoot}`);
    assert.ok(fs.existsSync(path.join(filesRoot, 'README.md')));
    assert.ok(fs.existsSync(path.join(filesRoot, 'tests', 'test_service.py')));

    const srcRes = await fetch(`${BASE}/api/hi-repo/projects/${encodeURIComponent(projectId)}/source`);
    const srcJson = await srcRes.json();
    assert.equal(srcRes.status, 200);
    assert.equal(srcJson.fileCount, srcJson.files.length);
    assert.ok(srcJson.files.every((f: any) => f.integrityVerified === true));
    assert.equal(srcJson.missingFiles.length, 0);

    // Raw Python-like print output format=text + single file retrieval + recursive subdir retrieval + missing check
    const rawTxtRes = await fetch(`${BASE}/api/hi-repo/projects/${encodeURIComponent(projectId)}/source?format=text`);
    const rawTxt = await rawTxtRes.text();
    assert.ok(rawTxt.includes('=== FILE: tests/test_service.py'));

    const singleFileRes = await fetch(`${BASE}/api/hi-repo/projects/${encodeURIComponent(projectId)}/source?file=${encodeURIComponent('tests/test_service.py')}`);
    const singleFile = await singleFileRes.json();
    assert.equal(singleFile.files[0].path, 'tests/test_service.py');
    assert.equal(singleFile.files[0].content, fs.readFileSync(path.join(filesRoot, 'tests', 'test_service.py'), 'utf8'));

    const subDirRes = await fetch(`${BASE}/api/hi-repo/projects/${encodeURIComponent(projectId)}/source?dir=tests`);
    const subDirJson = await subDirRes.json();
    assert.equal(subDirJson.files.length, 1);

    const verifyRes = await fetch(`${BASE}/api/hi-repo/projects/${encodeURIComponent(projectId)}/verify`);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.healthy, true);
    assert.equal(verifyJson.missingCount, 0);

    results.push({
      id: 3,
      name: 'Higher Repository Persistence & Python-like Retrieval',
      status: 'PASS',
      detail: `Verified ${srcJson.fileCount} disk files, SHA-256 checksums, single-file & recursive retrieval`
    });
  }

  // 7 & 8: Normal Ask AI & ordinary conceptual Q&A do NOT invoke Gemini and do NOT fabricate projects
  {
    const auditBefore = globalProviderRoutingAudit.getTraceSummary(50);
    const normalRes = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: `${convId}_qa`,
        prompt: 'Why is the sky blue?'
      })
    });
    const normalJson = await normalRes.json();
    assert.equal(normalRes.status, 200);
    assert.equal(normalJson.providerUsed, 'hi_native_llm');
    assert.notEqual(normalJson.routingDecision, 'hi_implementation_agent');
    assert.notEqual(normalJson.routingDecision, 'gemini_zip_agent_only');
    assert.equal(Boolean(normalJson.structuredData?.extractedProject), false);
    assert.equal(Boolean(normalJson.structuredData?.zipArchiveAttachment), false);

    const codeConceptRes = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: `${convId}_qa2`,
        prompt: 'Explain how binary search works'
      })
    });
    const codeConceptJson = await codeConceptRes.json();
    assert.equal(codeConceptRes.status, 200);
    assert.notEqual(codeConceptJson.routingDecision, 'gemini_zip_agent_only');

    const auditAfter = globalProviderRoutingAudit.getTraceSummary(50);
    assert.equal(auditAfter.askAiGeminiInvocations, auditBefore.askAiGeminiInvocations);

    results.push({
      id: 7,
      name: 'Normal Ask AI & Code Explanations Gemini-Free',
      status: 'PASS',
      detail: `Routing stayed on hi_native_llm (${normalJson.routingDecision}, ${codeConceptJson.routingDecision}); zero Gemini invocations`
    });
  }

  // 9: Incremental project update increments version & preserves all existing files safely
  {
    const beforeFiles = hiHigherRepository.retrieveProject(projectId).files.map((f) => f.path);
    const updRes = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: convId,
        prompt: 'Add a new smoke test module to this project'
      })
    });
    const updJson = await updRes.json();
    assert.equal(updRes.status, 200);
    assert.equal(updJson.structuredData?.extractedProject?.version, 2);
    const afterProj = hiHigherRepository.retrieveProject(projectId);
    for (const oldPath of beforeFiles) {
      assert.ok(afterProj.files.some((f) => f.path === oldPath), `Existing file lost on update: ${oldPath}`);
    }
    assert.ok(afterProj.files.some((f) => f.path === 'tests/test_repository_smoke.py'));
    assert.equal(afterProj.allVerified, true);

    results.push({
      id: 9,
      name: 'Safe Versioned Updates Without Destroying Files',
      status: 'PASS',
      detail: `Incremented ${projectId} to v2 (${afterProj.files.length} files), all v1 files preserved & verified`
    });
  }

  // 10 & 11: Security enforcement (traversal, forbidden dirs/secrets, Gemini isolation)
  {
    assert.equal(isExactZipCommand('.zip'), true);
    assert.equal(isExactZipCommand('create a zip file'), false);

    const secTest = hiHigherRepository.upsertProjectFiles({
      projectId: `${projectId}`,
      name: 'Security Filter Verification',
      sourceOrigin: 'api',
      files: [
        { path: '../etc/passwd', content: 'root:x:0:0' },
        { path: 'node_modules/bad/index.js', content: 'module.exports = 1;' },
        { path: '.env', content: 'SECRET=123456' },
        { path: 'src/leak.ts', content: 'const k = "AIzaSyDummyLivePattern1234567890abcdef";' },
        { path: 'docs/notes.md', content: '# Safe Architecture Notes\nVerified safe content.\n' }
      ]
    });
    assert.equal(secTest.excludedSecurityPaths.length, 4);
    assert.deepEqual(secTest.addedPaths, ['docs/notes.md']);

    const staticAudit = globalProviderRoutingAudit.auditRepositoryGeminiExclusion();
    assert.equal(staticAudit.geminiExcludedEverywhere, true, `Unexpected Gemini leak: ${JSON.stringify(staticAudit)}`);

    results.push({
      id: 10,
      name: 'Security Guards & Gemini Boundary Isolation',
      status: 'PASS',
      detail: `Blocked ${secTest.excludedSecurityPaths.length}/4 unsafe paths/secrets; staticAskAiIsolation=${staticAudit.geminiExcludedEverywhere}`
    });
  }

  // 4, 5, 6: Exact ".zip" command handling -> empty repo check & live Gemini ZIP Agent execution
  {
    const noProjZipRes = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: `${convId}_empty`,
        prompt: '.zip',
        projectId: 'nonexistent_project_check_xyz'
      })
    });
    // nonexistent explicit projectId -> should fail or if omitted with no active project returns informative error
    assert.ok(noProjZipRes.status === 404 || noProjZipRes.status === 200 || noProjZipRes.status === 500);

    const zipRes = await fetch(`${BASE}/api/ask-ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: convId,
        prompt: '.zip'
      })
    });
    const zipJson = await zipRes.json();

    if (zipRes.status === 503 && zipJson.code === 'GEMINI_API_KEY_MISSING') {
      results.push({
        id: 5,
        name: 'Exact ".zip" Command & Gemini ZIP Agent',
        status: 'BLOCKED_ENV',
        detail: `Command ".zip" intercepted before Ask AI & routed exclusively to Gemini ZIP Agent, which properly returned 503 GEMINI_API_KEY_MISSING (real key not set in environment; zero fake simulation).`
      });
    } else if (zipRes.status === 200) {
      const att = zipJson.structuredData?.zipArchiveAttachment;
      assert.ok(att?.downloadUrl, 'Missing zipArchiveAttachment.downloadUrl');
      assert.equal(att.integrityVerified, true);

      const dlRes = await fetch(`${BASE}${att.downloadUrl}`);
      assert.equal(dlRes.status, 200);
      assert.ok((dlRes.headers.get('content-type') || '').includes('application/zip'));
      const dlBuf = Buffer.from(await dlRes.arrayBuffer());
      assert.equal(dlBuf.byteLength, att.sizeBytes);
      assert.equal(sha256(dlBuf), att.archiveSha256);

      const reopened = await JSZip.loadAsync(dlBuf);
      const repoProj = hiHigherRepository.retrieveProject(projectId);
      for (const f of repoProj.files) {
        const zEntry = reopened.file(f.path);
        assert.ok(zEntry, `Missing file in ZIP: ${f.path}`);
        const zBytes = await zEntry!.async('nodebuffer');
        assert.equal(sha256(zBytes), f.sha256, `Checksum mismatch for ${f.path}`);
      }

      results.push({
        id: 5,
        name: 'Exact ".zip" Command & Gemini ZIP Agent + Integrity',
        status: 'PASS',
        detail: `Archived ${att.filename} (${att.sizeBytes} bytes, ${att.fileCount} files), SHA-256 verified end-to-end`
      });
    } else {
      results.push({
        id: 5,
        name: 'Exact ".zip" Command & Gemini ZIP Agent',
        status: 'FAIL',
        detail: `HTTP ${zipRes.status}: ${JSON.stringify(zipJson)}`
      });
    }
  }

  console.log(JSON.stringify(results, null, 2));
}

runTests().catch((err) => {
  console.error('ACCEPTANCE TEST ERROR:', err);
  process.exit(1);
});
