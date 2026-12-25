// Build-time tooling only. The distributed app has no npm dependencies.
const fs=require('node:fs')
const {NtExecutable,NtExecutableResource}=require('pe-library')
const {Data,Resource}=require('resedit')
const version=require('../Sources/Windows/package.json').version
const exe=NtExecutable.from(fs.readFileSync(0))
const resource=NtExecutableResource.from(exe)
const icons=Data.IconFile.from(fs.readFileSync('Assets/Interface/Local.ico')).icons
const groups=Resource.IconGroupEntry.fromEntries(resource.entries)
const versions=Resource.VersionInfo.fromEntries(resource.entries)
if(!groups.length||!versions.length||icons.length<5)throw Error('Missing executable resources')
for(const group of groups)
  Resource.IconGroupEntry.replaceIconsForResource(resource.entries,group.id,group.lang,icons.map(i=>i.data))
for(const entry of versions){
  for(const lang of entry.getAllLanguagesForStringValues()){
    entry.setFileVersion(...version.split('.').map(Number),0,lang.lang)
    entry.setProductVersion(...version.split('.').map(Number),0,lang.lang)
    entry.setStringValues(lang,{ProductName:'无限相册',FileDescription:'无限相册',InternalName:'无限相册',OriginalFilename:'无限相册.exe',CompanyName:'无限相册'})
  }
  entry.outputToResourceEntries(resource.entries)
}
resource.outputResource(exe)
const binary=Buffer.from(exe.generate())
const check=NtExecutableResource.from(NtExecutable.from(binary))
if(!Resource.IconGroupEntry.fromEntries(check.entries).every(g=>g.icons.length===icons.length))throw Error('Missing artwork')
if(!binary.includes(Buffer.from('无限相册.exe','utf16le'))) throw Error('Version info not present')
fs.writeFileSync(process.argv[2],binary)
