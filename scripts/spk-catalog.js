// 패키지 센터가 읽는 목록을 만든다: node scripts/spk-catalog.js 파일.spk 받는주소 [그림주소]
// 형식은 DSM 7의 패키지 소스. 버전, 크기, md5를 파일에서 직접 읽어 적는다
const { execFileSync } = require('node:child_process'), { createHash } = require('node:crypto'), fs = require('node:fs');
const [file, link, icon] = process.argv.slice(2), info = execFileSync('tar', ['xOf', file, 'INFO'], { encoding: 'utf8' });
const get = k => { const m = new RegExp(`^${k}="(.*)"$`, 'm').exec(info); if (!m) throw new Error('INFO에 없음: ' + k); return m[1]; };
if (!/^https:\/\//.test(link || '')) throw new Error('받는 주소가 필요해요');
process.stdout.write(JSON.stringify({ keyrings: [], packages: [{ package: get('package'), version: get('version'), dname: get('displayname'), desc: get('description'), link,
  md5: createHash('md5').update(fs.readFileSync(file)).digest('hex'), size: fs.statSync(file).size, maintainer: get('maintainer'), thumbnail: icon ? [icon] : [], snapshot: [],
  qinst: true, qstart: true, qupgrade: true, deppkgs: null, conflictpkgs: null, depsers: null, beta: false, changelog: '' }] }, null, 1) + '\n');
