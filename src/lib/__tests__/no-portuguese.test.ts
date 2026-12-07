import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PACKAGE_ROOT } from '../paths.js';

const SCANNED_ROOTS = ['src', 'templates', 'README.md', 'CLAUDE.md'];
const SCANNED_EXTENSIONS = /\.(ts|mjs|js|md|json|sh)$/;

const DETECTION_DATA = [
  'templates/hooks/lib/portuguese.mjs',
  'templates/skills/session-insights/scripts/',
];

const ACCEPTED_INPUT = [
  'sem review',
  'sim',
  'não',
  'ajustar',
  'cancelar',
  'refazer',
  'claudião',
  'Concluído',
  'ative quando',
  "'quando'",
  "'uma'",
  "'esse'",
  "'este'",
];

const PORTUGUESE_WORDS = `
falhou falha ausente nada fazer pasta sumiu mergeado limpo proximos passos nao voce sao tambem entao
porque quando isso esse essa ainda agora depois arquivo erro sucesso regra instalado instalada rode
rodar aviso atualizado encontrado ignorado mantido removido criado pronto feito usuario senha banco
configuracao auxiliares uma pelo pela seu sua aqui voltar executar abrir sessao credencial leitura
escrita nenhum nenhuma todos todas cada desde apos sobre entre segue seguir deve precisa pode estao
foi vai vem campo ative
`.split(/\s+/).filter(Boolean);

const WORD_PATTERN = new RegExp(`(?<![\\p{L}\\d_])(${PORTUGUESE_WORDS.join('|')})(?![\\p{L}\\d_])`, 'u');
const ACCENTED = /[ãõçáéíóúâêôàÃÕÇÁÉÍÓÚÂÊÔÀ]/u;

function isDetectionData(path: string): boolean {
  return DETECTION_DATA.some((entry) => path === entry || path.startsWith(entry));
}

function isTest(path: string): boolean {
  return path.includes('/__tests__/') || path.includes('/tests/');
}

function shippedFiles(): string[] {
  const files: string[] = [];
  const walk = (absolute: string): void => {
    const path = relative(PACKAGE_ROOT, absolute);
    if (path.includes('node_modules') || path.includes('__pycache__')) return;
    if (statSync(absolute).isDirectory()) {
      for (const entry of readdirSync(absolute)) walk(join(absolute, entry));
      return;
    }
    if (SCANNED_EXTENSIONS.test(path) && !isTest(path) && !isDetectionData(path)) files.push(path);
  };
  for (const root of SCANNED_ROOTS) walk(join(PACKAGE_ROOT, root));
  return files;
}

function withoutAcceptedInput(line: string): string {
  return ACCEPTED_INPUT.reduce(
    (current, phrase) => current.replace(new RegExp(`(?<![\\p{L}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu'), ''),
    line,
  );
}

function portugueseFindings(path: string, text: string): string[] {
  return text.split('\n').flatMap((line, index) => {
    const cleaned = withoutAcceptedInput(line);
    const word = cleaned.match(WORD_PATTERN)?.[0] ?? (cleaned.match(/\p{L}{3,}/gu) ?? []).find((candidate) => ACCENTED.test(candidate));
    return word ? [`${path}:${index + 1} "${word}"`] : [];
  });
}

describe('shipped text is in English', () => {
  it('flags Portuguese words and accented words', () => {
    expect(portugueseFindings('x.ts', "warn('redact-secrets falhou')")).toEqual(['x.ts:1 "falhou"']);
    expect(portugueseFindings('x.ts', "info('configuração salva')")).toEqual(['x.ts:1 "configuração"']);
    expect(portugueseFindings('x.md', 'Apply it? (yes (or sim) / cancel (cancelar))')).toEqual([]);
    expect(portugueseFindings('x.md', 'end the message with `sem review`')).toEqual([]);
    expect(portugueseFindings('x.md', 'No TODOs without a linked issue')).toEqual([]);
    expect(portugueseFindings('x.mjs', 'const IDENTIFIER = /[A-Za-zÀ-ɏ]+/;')).toEqual([]);
  });

  it('has no Portuguese outside the detection data and the accepted approval words', () => {
    const findings = shippedFiles().flatMap((path) => portugueseFindings(path, readFileSync(join(PACKAGE_ROOT, path), 'utf-8')));
    expect(findings).toEqual([]);
  });
});
