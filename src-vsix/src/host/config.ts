import * as vscode from 'vscode';

export type SpectreTableStyle = 'unified' | 'github' | 'striped' | 'bordered' | 'minimal';
export type SpectreMermaidTheme = 'vscode' | 'spectre' | 'neutral' | 'default' | 'base' | 'forest' | 'dark';
export type SpectreMermaidFit = 'fit' | 'actual' | 'stretch';

export interface SpectreSettingsPayload {
  tableStyle: SpectreTableStyle;
  mermaidLightTheme: SpectreMermaidTheme;
  mermaidDarkTheme: SpectreMermaidTheme;
  mermaidFit: SpectreMermaidFit;
  plantumlMaxSvgSize: number;
  tintColor: string;
}

export interface WorkspaceLimits {
  maxFiles: number;
  maxFileSizeKb: number;
}

const TABLE_STYLES: SpectreTableStyle[] = ['unified', 'github', 'striped', 'bordered', 'minimal'];
const MERMAID_THEMES: SpectreMermaidTheme[] = ['vscode', 'spectre', 'neutral', 'default', 'base', 'forest', 'dark'];
const MERMAID_FITS: SpectreMermaidFit[] = ['fit', 'actual', 'stretch'];

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

const DEFAULT_PLANTUML_MAX_SVG_SIZE = 8192;

function normalizePlantUmlMaxSvgSize(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return DEFAULT_PLANTUML_MAX_SVG_SIZE;
  return Math.floor(numeric);
}

function normalizeTintColor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
  }
  return '';
}

export function getSpectreSettings(): SpectreSettingsPayload {
  const config = vscode.workspace.getConfiguration('spectre');
  return {
    tableStyle: pick(config.get('markdown.tableStyle'), TABLE_STYLES, 'unified'),
    mermaidLightTheme: pick(config.get('mermaid.lightTheme'), MERMAID_THEMES, 'vscode'),
    mermaidDarkTheme: pick(config.get('mermaid.darkTheme'), MERMAID_THEMES, 'vscode'),
    mermaidFit: pick(config.get('mermaid.fit'), MERMAID_FITS, 'actual'),
    plantumlMaxSvgSize: normalizePlantUmlMaxSvgSize(config.get('plantuml.maxSvgSize')),
    tintColor: normalizeTintColor(config.get('appearance.tintColor'))
  };
}

export function getWorkspaceLimits(): WorkspaceLimits {
  const config = vscode.workspace.getConfiguration('spectre');
  const rawMaxFiles = Number(config.get('workspace.maxFiles', 400));
  const rawMaxFileSizeKb = Number(config.get('workspace.maxFileSizeKb', 1024));
  const maxFiles = Number.isFinite(rawMaxFiles)
    ? Math.max(50, Math.min(5000, Math.round(rawMaxFiles)))
    : 400;
  const maxFileSizeKb = Number.isFinite(rawMaxFileSizeKb)
    ? Math.max(64, Math.min(16384, Math.round(rawMaxFileSizeKb)))
    : 1024;
  return { maxFiles, maxFileSizeKb };
}
