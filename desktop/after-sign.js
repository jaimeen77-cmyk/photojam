// 작업 관리자는 실행 파일의 FileDescription을 이름으로 보여 준다. electron-builder는 여기에 productName(포토잼)을 넣고 따로 정하는 설정이 없어서 다시 쓴다.
// productName을 바꾸면 설정 폴더와 바로 가기 이름까지 바뀌므로 그대로 둔다.
// 실행 파일을 고치므로, 나중에 코드 서명을 넣으면 서명보다 먼저 하도록 옮겨야 한다.
const { NtExecutable, NtExecutableResource, Resource } = require('resedit');
const fs = require('node:fs'), path = require('node:path');

exports.default = async ({ appOutDir, electronPlatformName }) => {
  if (electronPlatformName !== 'win32') return;
  const file = path.join(appOutDir, 'photojam.exe'), exe = NtExecutable.from(fs.readFileSync(file)), res = NtExecutableResource.from(exe);
  const info = Resource.VersionInfo.fromEntries(res.entries)[0];
  for (const lang of info.getAllLanguagesForStringValues()) info.setStringValues(lang, { FileDescription: 'photojam' });
  info.outputToResourceEntries(res.entries); res.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
};
