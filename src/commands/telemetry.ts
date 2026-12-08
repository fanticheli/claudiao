import chalk from 'chalk';
import inquirer from 'inquirer';
import { TELEMETRY_FILE } from '../lib/paths.js';
import {
  blockedByEnvironment,
  buildPayload,
  disableTelemetry,
  enableTelemetry,
  readTelemetryState,
  telemetryEndpoint,
} from '../lib/telemetry.js';
import { readConfig } from '../lib/disabled.js';
import { resolveActiveModules } from '../lib/modules.js';
import { banner, success, info, heading, dim, raw, warn } from '../lib/format.js';

export type TelemetryStatusLabel = 'on' | 'off' | 'undecided' | 'blocked';

export function describeTelemetry(): { label: TelemetryStatusLabel; blockedBy: string | null } {
  const blockedBy = blockedByEnvironment();
  if (blockedBy) return { label: 'blocked', blockedBy };
  const state = readTelemetryState();
  if (!state) return { label: 'undecided', blockedBy: null };
  return { label: state.enabled ? 'on' : 'off', blockedBy: null };
}

export function telemetryOn(): void {
  banner();
  heading('Enabling anonymous telemetry');
  enableTelemetry();
  success('Telemetry enabled');
  dim('Only the fields shown by `claudiao telemetry show` are sent. Details: TELEMETRY.md');
  const blockedBy = blockedByEnvironment();
  if (blockedBy) warn(`${blockedBy} is set in this environment, so nothing is sent here`);
}

export function telemetryOff(): void {
  banner();
  heading('Disabling anonymous telemetry');
  disableTelemetry();
  success('Telemetry disabled and the install id deleted');
}

export function telemetryStatus(): void {
  banner();
  heading('Telemetry status');
  raw('');
  const { label, blockedBy } = describeTelemetry();
  const text: Record<TelemetryStatusLabel, string> = {
    on: chalk.green('enabled'),
    off: chalk.yellow('disabled'),
    undecided: chalk.yellow('disabled (never asked)'),
    blocked: chalk.yellow(`disabled by ${blockedBy}`),
  };
  raw(`  State: ${text[label]}`);
  dim(`  File: ${TELEMETRY_FILE}`);
  dim(`  Endpoint: ${telemetryEndpoint() ?? 'not configured'}`);
  raw('');
  if (label !== 'on') dim('Run `claudiao telemetry on` to share anonymous usage stats.');
}

export function telemetryShow(): void {
  banner();
  heading('Payload sent after each command');
  dim('Exactly this JSON, with the command name and its result filled in at run time.');
  raw('');
  const state = readTelemetryState();
  const payload = buildPayload({
    installId: state?.installId ?? '<created when you run claudiao telemetry on>',
    command: 'doctor',
    status: 'ok',
    modules: resolveActiveModules(readConfig().modules),
  });
  raw(JSON.stringify(payload, null, 2));
  raw('');
  if (!state?.enabled) info('Telemetry is off: nothing is sent.');
}

export async function askTelemetryConsent(): Promise<void> {
  if (!process.stdin.isTTY || readTelemetryState() || blockedByEnvironment()) return;
  raw('');
  const { share } = await inquirer.prompt<{ share: boolean }>([
    {
      type: 'confirm',
      name: 'share',
      message: 'Share anonymous usage stats? (command name, version, modules, OS; no paths or content, see TELEMETRY.md)',
      default: false,
    },
  ]);
  if (share) {
    enableTelemetry();
    success('Telemetry enabled. Turn it off any time with: claudiao telemetry off');
  } else {
    disableTelemetry();
    dim('Telemetry stays off. Turn it on any time with: claudiao telemetry on');
  }
}
