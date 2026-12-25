// 시험할 앱의 화면을 준비한다. 버전 번호를 주면 공개된 설치 파일을 받아 풀고, 'here'면 지금 코드로 만든다.
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), KEEP = path.join(os.tmpdir(), 'photojam-builds'), RELEASES = 'https://github.com/jaimeen77-cmyk/photojam-release/releases/download/';
const run = (c, ...a) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 });

// kind: phone(APK의 화면), nas(패키지의 ui 폴더), pc(일렉트론에 넘길 app.asar나 폴더)
function build(kind, version) {
  if (!['phone', 'nas', 'pc'].includes(kind)) throw new Error('phone, nas, pc 중에서 골라 주세요');
  if (version === 'here') {
    if (kind === 'phone') { run('sh', path.join(ROOT, 'scripts/build.sh'), 'app'); return path.join(ROOT, 'www'); }
    if (kind === 'pc') { run('sh', path.join(ROOT, 'scripts/build.sh'), 'desktop'); return path.join(ROOT, 'desktop'); }
    run('sh', path.join(ROOT, 'scripts/build-spk.sh')); const d = path.join(KEEP, 'here-nas'); fs.rmSync(d, { recursive: true, force: true }); fs.cpSync(path.join(ROOT, 'dist-spk/pkg/ui'), d, { recursive: true }); return d;
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('버전은 0.6.64처럼 적거나 here로 적어 주세요');
  const dir = path.join(KEEP, version, kind), done = { phone: 'assets/public', nas: 'ui', pc: 'resources/app.asar' }[kind], out = path.join(dir, done), ok = path.join(dir, '다 풀었음');
  if (fs.existsSync(ok)) return out;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const name = { phone: `photojam-${version}.apk`, nas: `photojam-nas-${version}.spk`, pc: `photojam-setup-${version}.exe` }[kind], f = path.join(dir, name), here = process.env.PHOTOJAM_RELEASES;
  if (here && fs.existsSync(path.join(here, name))) fs.copyFileSync(path.join(here, name), f); else run('curl', '-sSfL', '--retry', '4', '-o', f, `${RELEASES}v${version}/${name}`);
  if (kind === 'phone') run('unzip', '-q', f, 'assets/public/*', '-d', dir);
  else if (kind === 'nas') { run('tar', 'xf', f, '-C', dir, 'package.tgz'); run('tar', 'xzf', path.join(dir, 'package.tgz'), '-C', dir); }
  else { run('7z', 'e', '-y', '-o' + dir, f, '$PLUGINSDIR/app-64.7z'); run('7z', 'x', '-y', '-o' + dir, path.join(dir, 'app-64.7z'), 'resources/*'); fs.rmSync(path.join(dir, 'app-64.7z')); }
  fs.rmSync(f); fs.writeFileSync(ok, ''); return out;
}
module.exports = { build };
if (require.main === module) for (const k of process.argv.slice(3)) console.log(build(k, process.argv[2]));
