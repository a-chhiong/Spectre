import { BehaviorSubject } from 'rxjs';
import type { TableStyle } from '../core/markdown/markdown-render';

export type MermaidThemeChoice = 'vscode' | 'spectre' | 'neutral' | 'default' | 'base' | 'forest' | 'dark';
export type MermaidFitMode = 'fit' | 'actual' | 'stretch';
export type CodeFontChoice = 'consolas' | 'cascadia' | 'fira' | 'jetbrains' | 'system';

export const CODE_FONT_CHOICES: Array<{ id: CodeFontChoice; label: string; stack: string }> = [
  { id: 'consolas', label: 'Consolas', stack: "Consolas, 'Cascadia Mono', 'SF Mono', ui-monospace, monospace" },
  { id: 'cascadia', label: 'Cascadia Mono', stack: "'Cascadia Mono', Consolas, 'SF Mono', ui-monospace, monospace" },
  { id: 'fira', label: 'Fira Code', stack: "'Fira Code', Consolas, 'Cascadia Mono', ui-monospace, monospace" },
  { id: 'jetbrains', label: 'JetBrains Mono', stack: "'JetBrains Mono', Consolas, ui-monospace, monospace" },
  { id: 'system', label: 'System Mono', stack: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" }
];

export const MERMAID_THEME_CHOICES: MermaidThemeChoice[] = [
  'vscode',
  'spectre',
  'neutral',
  'default',
  'base',
  'forest',
  'dark'
];
export const MERMAID_FIT_MODES: MermaidFitMode[] = ['fit', 'actual', 'stretch'];
export const DEFAULT_TINT_COLOR = '#0faebd';
export const DEFAULT_PLANTUML_MAX_SVG_SIZE = 8192;

export function normalizePlantUmlMaxSvgSize(value: unknown): number {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim().length > 0
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric) || numeric < 0) return DEFAULT_PLANTUML_MAX_SVG_SIZE;
  return Math.floor(numeric);
}

export function normalizeTintColor(value: unknown): string {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
  }
  return '';
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}

function darkenHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const factor = 1 - amount;
  const toHex = (channel: number) =>
    Math.max(0, Math.min(255, Math.round(channel * factor)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function readStorage(key: string, fallback: string): string {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // ignore storage failures
  }
}

function readBool(key: string, fallback: boolean): boolean {
  const raw = readStorage(key, String(fallback));
  return raw !== 'false';
}

function readFontSize(): number {
  const parsed = Number(readStorage('spectre_font_size', '14'));
  if (!Number.isFinite(parsed)) return 14;
  return Math.max(11, Math.min(22, Math.round(parsed)));
}

function readTableStyle(): TableStyle {
  const raw = readStorage('spectre_table_style', 'unified');
  const valid: TableStyle[] = ['unified', 'github', 'striped', 'bordered', 'minimal'];
  return (valid as string[]).includes(raw) ? (raw as TableStyle) : 'unified';
}

function readMermaidTheme(key: string): MermaidThemeChoice {
  const raw = readStorage(key, 'vscode');
  return (MERMAID_THEME_CHOICES as string[]).includes(raw) ? (raw as MermaidThemeChoice) : 'vscode';
}

function readMermaidFit(): MermaidFitMode {
  const raw = readStorage('spectre_mermaid_fit', 'actual');
  return (MERMAID_FIT_MODES as string[]).includes(raw) ? (raw as MermaidFitMode) : 'actual';
}

function readTintColor(): string {
  return normalizeTintColor(readStorage('spectre_tint_color', ''));
}

function readPlantUmlMaxSvgSize(): number {
  return normalizePlantUmlMaxSvgSize(
    readStorage('spectre_plantuml_max_svg_size', String(DEFAULT_PLANTUML_MAX_SVG_SIZE))
  );
}

function readCodeFont(): CodeFontChoice {
  const raw = readStorage('spectre_code_font', 'consolas');
  return CODE_FONT_CHOICES.some((c) => c.id === raw) ? (raw as CodeFontChoice) : 'consolas';
}

function resolveCodeFontStack(choice: CodeFontChoice): string {
  return CODE_FONT_CHOICES.find((c) => c.id === choice)?.stack ?? CODE_FONT_CHOICES[0].stack;
}

class SettingsService {
  readonly spellcheck$ = new BehaviorSubject<boolean>(readBool('spectre_spellcheck', true));
  readonly hybridMarkdown$ = new BehaviorSubject<boolean>(readBool('spectre_hybrid_markdown', false));
  readonly scrollSync$ = new BehaviorSubject<boolean>(readBool('spectre_scroll_sync', true));
  readonly fontSize$ = new BehaviorSubject<number>(readFontSize());
  readonly tableStyle$ = new BehaviorSubject<TableStyle>(readTableStyle());
  readonly mermaidLightTheme$ = new BehaviorSubject<MermaidThemeChoice>(readMermaidTheme('spectre_mermaid_light_theme'));
  readonly mermaidDarkTheme$ = new BehaviorSubject<MermaidThemeChoice>(readMermaidTheme('spectre_mermaid_dark_theme'));
  readonly mermaidFit$ = new BehaviorSubject<MermaidFitMode>(readMermaidFit());
  readonly plantumlMaxSvgSize$ = new BehaviorSubject<number>(readPlantUmlMaxSvgSize());
  readonly tintColor$ = new BehaviorSubject<string>(readTintColor());
  readonly codeFont$ = new BehaviorSubject<CodeFontChoice>(readCodeFont());

  constructor() {
    this.applyTypography();
    this.applyTintColor();
  }

  private applyTypography(): void {
    if (typeof document === 'undefined') return;
    const size = this.fontSize$.value;
    const stack = resolveCodeFontStack(this.codeFont$.value);
    const root = document.documentElement;
    root.style.setProperty('--editor-font-size', `${size}px`);
    root.style.setProperty('--git-code-size', `${Math.max(11, size - 1)}px`);
    root.style.setProperty('--font-mono', stack);
    root.style.setProperty('--git-code-font', stack);
    root.style.setProperty('--preview-font-scale', String((size / 14).toFixed(2)));
  }

  private applyTintColor(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const tint = normalizeTintColor(this.tintColor$.value);
    if (!tint) {
      root.style.removeProperty('--accent-color');
      root.style.removeProperty('--accent-color-rgb');
      root.style.removeProperty('--accent-hover');
      root.style.removeProperty('--accent-color-hover');
      root.style.removeProperty('--viewer-link');
      return;
    }
    const [r, g, b] = hexToRgb(tint);
    root.style.setProperty('--accent-color', tint);
    root.style.setProperty('--accent-color-rgb', `${r}, ${g}, ${b}`);
    const hover = darkenHex(tint, 0.16);
    root.style.setProperty('--accent-hover', hover);
    root.style.setProperty('--accent-color-hover', hover);
    root.style.setProperty('--viewer-link', tint);
  }

  setSpellcheck(enabled: boolean): void {
    this.spellcheck$.next(enabled);
    writeStorage('spectre_spellcheck', String(enabled));
  }

  toggleSpellcheck(): void {
    this.setSpellcheck(!this.spellcheck$.value);
  }

  setHybridMarkdown(enabled: boolean): void {
    this.hybridMarkdown$.next(enabled);
    writeStorage('spectre_hybrid_markdown', String(enabled));
  }

  toggleHybridMarkdown(): void {
    this.setHybridMarkdown(!this.hybridMarkdown$.value);
  }

  setScrollSync(enabled: boolean): void {
    this.scrollSync$.next(enabled);
    writeStorage('spectre_scroll_sync', String(enabled));
  }

  toggleScrollSync(): void {
    this.setScrollSync(!this.scrollSync$.value);
  }

  setFontSize(size: number): void {
    const clamped = Math.max(11, Math.min(22, Math.round(size)));
    this.fontSize$.next(clamped);
    writeStorage('spectre_font_size', String(clamped));
    this.applyTypography();
  }

  increaseFontSize(): void {
    this.setFontSize(this.fontSize$.value + 1);
  }

  decreaseFontSize(): void {
    this.setFontSize(this.fontSize$.value - 1);
  }

  resetFontSize(): void {
    this.setFontSize(14);
  }

  setTableStyle(style: TableStyle): void {
    this.tableStyle$.next(style);
    writeStorage('spectre_table_style', style);
  }

  setMermaidLightTheme(theme: MermaidThemeChoice): void {
    this.mermaidLightTheme$.next(theme);
    writeStorage('spectre_mermaid_light_theme', theme);
  }

  setMermaidDarkTheme(theme: MermaidThemeChoice): void {
    this.mermaidDarkTheme$.next(theme);
    writeStorage('spectre_mermaid_dark_theme', theme);
  }

  setMermaidFit(fit: MermaidFitMode): void {
    this.mermaidFit$.next(fit);
    writeStorage('spectre_mermaid_fit', fit);
  }

  setPlantUmlMaxSvgSize(size: number): void {
    const normalized = normalizePlantUmlMaxSvgSize(size);
    this.plantumlMaxSvgSize$.next(normalized);
    writeStorage('spectre_plantuml_max_svg_size', String(normalized));
  }

  setTintColor(color: string): void {
    const normalized = normalizeTintColor(color);
    this.tintColor$.next(normalized);
    writeStorage('spectre_tint_color', normalized);
    this.applyTintColor();
  }

  resetTintColor(): void {
    this.setTintColor('');
  }

  setCodeFont(choice: CodeFontChoice): void {
    const valid = CODE_FONT_CHOICES.some((c) => c.id === choice) ? choice : 'consolas';
    this.codeFont$.next(valid);
    writeStorage('spectre_code_font', valid);
    this.applyTypography();
  }
}

export const settingsService = new SettingsService();
