import { BehaviorSubject } from 'rxjs';
import type { TableStyle } from '../utils/markdown-render';

export type MermaidThemeChoice = 'spectre' | 'neutral' | 'default' | 'base' | 'forest' | 'dark';
export type MermaidFitMode = 'fit' | 'actual' | 'stretch';

export const MERMAID_THEME_CHOICES: MermaidThemeChoice[] = [
  'spectre',
  'neutral',
  'default',
  'base',
  'forest',
  'dark'
];
export const MERMAID_FIT_MODES: MermaidFitMode[] = ['fit', 'actual', 'stretch'];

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
  const raw = readStorage(key, 'spectre');
  return (MERMAID_THEME_CHOICES as string[]).includes(raw) ? (raw as MermaidThemeChoice) : 'spectre';
}

function readMermaidFit(): MermaidFitMode {
  const raw = readStorage('spectre_mermaid_fit', 'fit');
  return (MERMAID_FIT_MODES as string[]).includes(raw) ? (raw as MermaidFitMode) : 'fit';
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

  constructor() {
    this.applyTypography();
  }

  private applyTypography(): void {
    if (typeof document === 'undefined') return;
    const size = this.fontSize$.value;
    const root = document.documentElement;
    root.style.setProperty('--editor-font-size', `${size}px`);
    root.style.setProperty('--preview-font-scale', String((size / 14).toFixed(2)));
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
}

export const settingsService = new SettingsService();
