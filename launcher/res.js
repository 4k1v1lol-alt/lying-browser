// node res.js <raw.exe> <Lying.exe> <version>
const fs = require('fs'), path = require('path');
(async () => {
  const [, , from, to, version] = process.argv, R = await import('resedit');
  const [a, b = 0, c = 0, d = 0] = version.split('.').map(Number);
  const exe = R.NtExecutable.from(fs.readFileSync(from), { ignoreCert: true }), res = R.NtExecutableResource.from(exe);
  const icon = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icon.icons.map(x => x.data));
  const v = R.Resource.VersionInfo.createEmpty();
  v.setFileVersion(a, b, c, d, 1033);
  v.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'Lying', ProductName: 'Lying', FileVersion: version });
  v.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(to, Buffer.from(exe.generate()));
})().catch(e => { console.error(e); process.exit(1); });
