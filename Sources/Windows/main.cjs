const { app, BrowserWindow, Menu, ipcMain, dialog, session } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const {pathToFileURL} = require('node:url')
const page = path.join(__dirname, 'index.html')
const entry = pathToFileURL(page).href
// Reuse the pre-rename Chromium profile so local originals remain accessible.
if(process.platform==='win32' && !app.commandLine.hasSwitch('user-data-dir')){
  const legacy=path.join(app.getPath('appData'),'Photo Local')
  if(require('node:fs').existsSync(legacy))app.setPath('userData',legacy)
}
let main
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (main?.isMinimized()) main.restore()
    main?.focus()
  })
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionRequestHandler((_web, _permission, reply) => reply(false))
    session.defaultSession.webRequest.onBeforeRequest((req, reply) => {
      reply({cancel: ![entry,pathToFileURL(path.join(__dirname,'preload.cjs')).href].includes(req.url) && !/^(data|blob):/.test(req.url)})
    })
    if(process.platform==='win32')app.setAppUserModelId('local.photolocal.studio')
    main = new BrowserWindow({
      icon:path.join(__dirname,'Local.ico'),
      width: 1400, height: 900, minWidth: 930, minHeight: 620,
      backgroundColor:'#151517',title:'无限相册 1.0.1',show:false,
      webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    })
    main.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    main.webContents.on('will-navigate',event=>event.preventDefault())
    main.on('page-title-updated',event=>event.preventDefault())
    main.once('ready-to-show',()=>main.show())
    let batch=null
    ipcMain.handle('photo-folder',async(event,begin)=>{
      if(event.senderFrame!==main.webContents.mainFrame || event.senderFrame.url!==entry)throw Error('Invalid frame')
      batch=null
      if(!begin)return true
      const result=await dialog.showOpenDialog(main,{title:'选择批量导出位置',properties:['openDirectory','createDirectory']})
      if(result.canceled||!result.filePaths[0])return false
      batch=await fs.mkdtemp(path.join(result.filePaths[0],'无限相册 '))
      return path.basename(batch)
    })
    ipcMain.handle('save-photo',async(event,name,uri,group=false)=>{
      if (event.senderFrame!==main.webContents.mainFrame || event.senderFrame.url!==entry ||
        typeof name!=='string' || typeof uri!=='string' || uri.length>360000000 ||
        !/^data:image\/(png|jpeg);base64,/.test(uri)) throw Error('Invalid photo')
      const png=uri.startsWith('data:image/png')
      const ext=png?'png':'jpg'
      const stem=path.basename(name).replace(/\.(png|jpe?g)$/i,'').replace(/[<>:"|?*\\/\x00-\x1f]/g,'_').slice(0,150)
      if(group && (!batch || !stem || stem.length>120))throw Error('Batch not open')
      const choice=group ? {filePath:path.join(batch,stem+'.'+ext)} : await dialog.showSaveDialog(main,{title:'另存照片副本',defaultPath:path.join(app.getPath('pictures'),stem+'.'+ext),filters:[{name:ext.toUpperCase(),extensions:[ext]}]})
      if(choice.canceled||!choice.filePath)return false
      const data=Buffer.from(uri.slice(uri.indexOf(',')+1),'base64')
      const space=await fs.statfs(path.dirname(choice.filePath)).catch(()=>null)
      if(space && space.bavail*space.bsize<data.length)throw Error('Insufficient disk space')
      const file=await fs.open(choice.filePath,'wx')
      try {await file.writeFile(data)}
      catch(error){await file.close();await fs.unlink(choice.filePath).catch(()=>{});throw error}
      await file.close()
      return path.basename(choice.filePath)
    })
    await main.loadFile(page)
  })
  app.on('window-all-closed',()=>app.quit())
}
