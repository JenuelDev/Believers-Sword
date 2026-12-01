const { execFileSync } = require('node:child_process');
const { copyFileSync, mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Arch } = require('builder-util');

module.exports = async function buildStoreUpdater(context) {
    if (context.electronPlatformName !== 'win32' || !context.targets.some(target => target.name === 'appx')) return;

    const architecture = { ia32: 'Win32', x64: 'x64', arm64: 'ARM64' }[Arch[context.arch]];
    if (!architecture) throw new Error('Unsupported Windows Store updater architecture.');
    const source = path.join(__dirname, 'store-updater');
    const working = mkdtempSync(path.join(os.tmpdir(), 'believers-sword-store-updater-'));
    try {
        execFileSync('cmake', ['-S', source, '-B', working, '-A', architecture], { stdio: 'inherit', windowsHide: true });
        execFileSync('cmake', ['--build', working, '--config', 'Release'], { stdio: 'inherit', windowsHide: true });
        copyFileSync(
            path.join(working, 'Release', 'store-updater.exe'),
            path.join(context.appOutDir, 'resources', 'store-updater.exe')
        );
    } finally {
        rmSync(working, { recursive: true, force: true });
    }
};
