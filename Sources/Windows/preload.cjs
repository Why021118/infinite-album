const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('photoHost',{
  save:(name,data,group)=>ipcRenderer.invoke('save-photo',name,data,group),
  folder:begin=>ipcRenderer.invoke('photo-folder',begin)
})
