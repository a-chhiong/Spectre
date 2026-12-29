import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const desktopRoot = path.resolve(__dirname, '../apps/desktop');

describe('Tauri Windows NSIS installer upgrade behavior', () => {
  it('uses the vendored template that skips the stock Already Installed page for NSIS upgrades', () => {
    const config = JSON.parse(
      fs.readFileSync(path.join(desktopRoot, 'tauri.conf.json'), 'utf8')
    ) as { bundle?: { windows?: { nsis?: { template?: string; installMode?: string } } } };
    const nsis = config.bundle?.windows?.nsis;
    expect(nsis?.installMode).toBe('perMachine');
    expect(nsis?.template).toBe('nsis/installer.nsi');

    const templatePath = path.join(desktopRoot, nsis!.template!);
    expect(fs.existsSync(templatePath)).toBe(true);
    const template = fs.readFileSync(templatePath, 'utf8');
    expect(template).toContain('!include "pages\\reinstall.nsh"');
    expect(template).toContain('Function PageReinstallAuto');
    expect(template).toContain('Page custom PageReinstallAuto PageLeaveReinstall');
    expect(template).not.toContain('Page custom PageReinstall PageLeaveReinstall');
    // Legacy WiX/MSI installs keep the stock migration prompt; NSIS installs skip it.
    expect(template).toMatch(/Call FindWixInstall[\s\S]*?Abort[\s\S]*?Call PageReinstall/);
  });
});
