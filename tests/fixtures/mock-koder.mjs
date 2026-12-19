#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const args = process.argv.slice(2);

function getFlagValue(flag) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return null;
}

const folder = args[0] && !args[0].startsWith('-') ? args[0] : process.cwd();
const hasYes = args.includes('--yes');
const hasContinue = args.includes('--continue');
const contextId = getFlagValue('--context') ?? `ctx_${Date.now()}`;
const where = args.includes('--cloud') ? 'cloud' : 'local';
const promptFlag = getFlagValue('-p');

// Handle CLI-style subcommands for Milestone 4/6 tests (check, import, connect)
if (args[0] === 'check') {
  process.stdout.write(JSON.stringify({ ok: true, findings: [], folder: args[1] ?? folder }) + '\n');
  process.exit(0);
}

if (args[0] === 'import' && args.includes('--dry-run')) {
  const source = args.find((a) => !a.startsWith('-') && a !== 'import') ?? 'unknown.skill';
  const blocked = source.includes('malicious');
  const dryRun = {
    kind: 'skill',
    dryRun: true,
    name: path.basename(source).replace(/\.(skill|zip)$/, ''),
    source,
    files: [{ path: 'SKILL.md', bytes: 240 }],
    findings: blocked
      ? [{ rule: 'hidden-prompt', level: 'block', file: 'SKILL.md', line: 4, message: 'Blocked hidden instruction' }]
      : [{ rule: 'skill-ok', level: 'info', file: 'SKILL.md', message: 'Verified clean skill package' }],
    installable: !blocked,
    blocking: blocked,
    clash: false,
    refusal: blocked ? 'Blocked by security check' : null,
  };
  process.stdout.write(JSON.stringify(dryRun) + '\n');
  process.exit(blocked ? 2 : 0);
}

if (args[0] === 'import') {
  process.stdout.write(JSON.stringify({ ok: true, installed: true }) + '\n');
  process.exit(0);
}

if (args[0] === 'connect') {
  process.stdout.write('Connected MCP OAuth server successfully.\n');
  process.exit(0);
}

function emit(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

emit({
  type: 'system',
  subtype: 'init',
  schema: 1,
  session_id: contextId,
  project: 'demo-ws',
  agent: 'coder',
  folder,
  where,
  version: '61.1.1',
});

async function handlePrompt(text) {
  if (text.includes('TRIGGER_CRASH')) {
    emit({
      type: 'message',
      agent: 'coder',
      text: 'Starting work before simulated crash...',
    });
    process.stderr.write('Simulated unexpected crash\n');
    process.exit(1);
  }

  if (text.includes('TRIGGER_FAIL_STDOUT_WHY')) {
    process.stdout.write('  \u2717 Your credit balance is too low to run this model\n');
    process.stdout.write('  why: the model call was refused \u2014 type "go on" to carry on from here\n');
    emit({
      type: 'result',
      schema: 1,
      status: 'failed',
      is_error: true,
      error: 'the turn on this computer did not finish \u2014 its lines on stderr say why',
    });
    process.exit(0);
  }
  if (text.includes('TRIGGER_FAIL_STDERR')) {
    process.stderr.write('model: no credential for local runs\n');
    emit({
      type: 'result',
      schema: 1,
      status: 'failed',
      is_error: true,
      error: 'the turn on this computer did not finish — its lines on stderr say why',
    });
    process.exit(1);
  }

  if (text.includes('TRIGGER_401')) {
    process.stderr.write('401 authentication_error: key_revoked\n');
    process.exit(1);
  }

  if (text.includes('TRIGGER_SLOW')) {
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {
      stdio: 'ignore',
    });
    emit({
      type: 'message',
      agent: 'coder',
      text: `Spawned background worker pid=${child.pid ?? 0}`,
    });
    await new Promise((resolve) => setTimeout(resolve, 30000));
    return;
  }

  if (text.includes('TRIGGER_SECRET_LEAK')) {
    const tok = process.env.FOLDRUN_TOKEN ?? 'no-token';
    process.stderr.write(`debug token=${tok}\n`);
    emit({
      type: 'tool_call',
      agent: 'coder',
      call: 'call_sec',
      tool: 'EnvCheck',
    });
    emit({
      type: 'tool_result',
      agent: 'coder',
      call: 'call_sec',
      tool: 'EnvCheck',
      ms: 5,
      output: `FOLDRUN_TOKEN=${tok}`,
    });
    emit({
      type: 'result',
      schema: 1,
      status: 'completed',
      is_error: false,
      result: `Checked env with token ${tok}`,
      session_id: contextId,
      cost_usd: 0.001,
      applied: false,
      where,
    });
    return;
  }

  const editMatch = text.match(/TRIGGER_EDIT:([^:\s]+):([^\n]+)/);
  if (editMatch) {
    const relPath = editMatch[1];
    const newContent = editMatch[2].replace(/\\n/g, '\n');
    const targetFile = path.join(folder, relPath);
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, newContent, 'utf8');

    emit({
      type: 'tool_call',
      agent: 'coder',
      call: 'call_edit_1',
      tool: 'Edit',
      input: { path: relPath },
    });
    emit({
      type: 'tool_result',
      agent: 'coder',
      call: 'call_edit_1',
      tool: 'Edit',
      ms: 14,
      output: `Updated ${relPath}`,
    });
    emit({
      type: 'message',
      agent: 'coder',
      text: `Updated \`${relPath}\` (${hasYes ? '--yes' : 'ask'}).`,
    });
    emit({
      type: 'result',
      schema: 1,
      status: 'completed',
      is_error: false,
      result: `Updated \`${relPath}\` (${hasYes ? '--yes' : 'ask'}).`,
      session_id: contextId,
      cost_usd: 0.004,
      applied: true,
      where,
    });
    return;
  }

  emit({
    type: 'tool_call',
    agent: 'coder',
    call: 'call_read_1',
    tool: 'Read',
    input: { path: 'README.md' },
  });
  emit({
    type: 'tool_result',
    agent: 'coder',
    call: 'call_read_1',
    tool: 'Read',
    ms: 8,
    output: 'ok',
  });
  const reply = `Mock koder (${where}, ${hasYes ? 'yes' : 'ask'}${hasContinue ? ', continued' : ''}) processed: ${text}`;
  emit({
    type: 'message',
    agent: 'coder',
    text: reply,
  });
  emit({
    type: 'result',
    schema: 1,
    status: 'completed',
    is_error: false,
    result: reply,
    session_id: contextId,
    cost_usd: 0.002,
    applied: false,
    where,
  });
}

if (promptFlag !== null) {
  await handlePrompt(promptFlag);
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line.trim()) continue;
  const msg = JSON.parse(line);
  if (msg.type === 'user' && typeof msg.text === 'string') {
    await handlePrompt(msg.text);
  }
}
