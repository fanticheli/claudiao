export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  event: string;
  [field: string]: unknown;
}

type Sink = (entry: LogEntry) => void;

let sink: Sink = (entry) => process.stdout.write(`${JSON.stringify(entry)}\n`);

export function setLogSink(next: Sink): void {
  sink = next;
}

function write(level: LogLevel, event: string, fields: Record<string, unknown>): void {
  sink({ level, event, ...fields });
}

export const logger = {
  info: (event: string, fields: Record<string, unknown> = {}) => write('info', event, fields),
  warn: (event: string, fields: Record<string, unknown> = {}) => write('warn', event, fields),
  error: (event: string, fields: Record<string, unknown> = {}) => write('error', event, fields),
};
