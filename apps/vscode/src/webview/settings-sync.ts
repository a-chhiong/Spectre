import type { Subscription } from 'rxjs';
import {
  settingsService,
  normalizePlantUmlMaxSvgSize,
  normalizeTintColor,
  MERMAID_FIT_MODES,
  MERMAID_THEME_CHOICES,
  type MermaidFitMode,
  type MermaidThemeChoice
} from '../../../../packages/workspace/src/services/settings';
import { TABLE_STYLES, type TableStyle } from '../../../../packages/core/src/domain/markdown/markdown-render';
import { postToHost } from './bridge';

export interface SpectreSettingsPayload {
  tableStyle?: string;
  mermaidLightTheme?: string;
  mermaidDarkTheme?: string;
  mermaidFit?: string;
  plantumlMaxSvgSize?: number | string;
  tintColor?: string;
}

type SettingValue = string | number;

interface SyncEntry {
  subscribe: (next: (value: SettingValue) => void) => Subscription;
  apply: (value: SettingValue) => void;
  section: string;
}

function isTableStyle(value: unknown): value is TableStyle {
  return typeof value === 'string' && (TABLE_STYLES as string[]).includes(value);
}

function isMermaidTheme(value: unknown): value is MermaidThemeChoice {
  return typeof value === 'string' && (MERMAID_THEME_CHOICES as string[]).includes(value);
}

function isMermaidFit(value: unknown): value is MermaidFitMode {
  return typeof value === 'string' && (MERMAID_FIT_MODES as string[]).includes(value);
}

export interface SettingsSync {
  apply(payload: SpectreSettingsPayload | null | undefined): void;
  dispose(): void;
}

export function initSettingsSync(): SettingsSync {
  let applyingFromHost = false;
  const subscriptions: Subscription[] = [];

  const entries: SyncEntry[] = [
    {
      section: 'markdown.tableStyle',
      subscribe: (next) => settingsService.tableStyle$.subscribe(next),
      apply: (value) => {
        if (isTableStyle(value) && settingsService.tableStyle$.value !== value) {
          settingsService.setTableStyle(value);
        }
      }
    },
    {
      section: 'mermaid.lightTheme',
      subscribe: (next) => settingsService.mermaidLightTheme$.subscribe(next),
      apply: (value) => {
        if (isMermaidTheme(value) && settingsService.mermaidLightTheme$.value !== value) {
          settingsService.setMermaidLightTheme(value);
        }
      }
    },
    {
      section: 'mermaid.darkTheme',
      subscribe: (next) => settingsService.mermaidDarkTheme$.subscribe(next),
      apply: (value) => {
        if (isMermaidTheme(value) && settingsService.mermaidDarkTheme$.value !== value) {
          settingsService.setMermaidDarkTheme(value);
        }
      }
    },
    {
      section: 'mermaid.fit',
      subscribe: (next) => settingsService.mermaidFit$.subscribe(next),
      apply: (value) => {
        if (isMermaidFit(value) && settingsService.mermaidFit$.value !== value) {
          settingsService.setMermaidFit(value);
        }
      }
    },
    {
      section: 'plantuml.maxSvgSize',
      subscribe: (next) => settingsService.plantumlMaxSvgSize$.subscribe(next),
      apply: (value) => {
        const next = normalizePlantUmlMaxSvgSize(value);
        if (settingsService.plantumlMaxSvgSize$.value !== next) {
          settingsService.setPlantUmlMaxSvgSize(next);
        }
      }
    },
    {
      section: 'appearance.tintColor',
      subscribe: (next) => settingsService.tintColor$.subscribe(next),
      apply: (value) => {
        const next = normalizeTintColor(value);
        if (settingsService.tintColor$.value !== next) {
          settingsService.setTintColor(next);
        }
      }
    }
  ];

  for (const entry of entries) {
    let first = true;
    subscriptions.push(
      entry.subscribe((value) => {
        if (first) {
          first = false;
          return;
        }
        if (applyingFromHost) return;
        postToHost({ type: 'update-setting', section: entry.section, value });
      })
    );
  }

  return {
    apply(payload) {
      if (!payload) return;
      applyingFromHost = true;
      try {
        if (payload.tableStyle !== undefined) {
          entries[0].apply(payload.tableStyle);
        }
        if (payload.mermaidLightTheme !== undefined) {
          entries[1].apply(payload.mermaidLightTheme);
        }
        if (payload.mermaidDarkTheme !== undefined) {
          entries[2].apply(payload.mermaidDarkTheme);
        }
        if (payload.mermaidFit !== undefined) {
          entries[3].apply(payload.mermaidFit);
        }
        if (payload.plantumlMaxSvgSize !== undefined) {
          entries[4].apply(payload.plantumlMaxSvgSize);
        }
        if (payload.tintColor !== undefined) {
          entries[5].apply(payload.tintColor);
        }
      } finally {
        applyingFromHost = false;
      }
    },
    dispose() {
      subscriptions.forEach((sub) => sub.unsubscribe());
      subscriptions.length = 0;
    }
  };
}
