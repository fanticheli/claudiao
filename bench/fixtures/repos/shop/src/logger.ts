export interface LogEntry {
  level: 'info' | 'warn' | 'error';
  message: string;
  [field: string]: unknown;
}

type LogSink = (entry: LogEntry) => void;

let sink: LogSink = () => undefined;

export function setLogSink(next: LogSink): void {
  sink = next;
}

function write(level: LogEntry['level'], message: string, fields: Record<string, unknown>): void {
  sink({ ...fields, level, message });
}

export const logger = {
  info: (message: string, fields: Record<string, unknown> = {}) => write('info', message, fields),
  warn: (message: string, fields: Record<string, unknown> = {}) => write('warn', message, fields),
  error: (message: string, fields: Record<string, unknown> = {}) => write('error', message, fields),
};
