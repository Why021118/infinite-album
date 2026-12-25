package local.photolocal.studio;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import java.util.UUID;
import android.os.Bundle;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;

public final class Studio extends Activity {
    private static final String PAGE = "https://appassets.androidplatform.net/index.html";
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private volatile Uri batchFolder;
    private final Files files = new Files();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff151517);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xff151517);
        root.addView(web);
        root.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                         insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                if (PAGE.equals(request.getUrl().toString()) && request.isForMainFrame()) {
                    try {return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));}
                    catch(IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picking != null) return false;
                picking = callback;
                Intent get = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try {startActivityForResult(get,1);}
                catch(RuntimeException e){picking=null;return false;}
                return true;
            }
        });
        web.addJavascriptInterface(files,"AndroidFiles");
        web.loadUrl(PAGE);
    }

    private void signal(String result) {
        if (!isDestroyed()) web.evaluateJavascript("window.photoSaveDone("+result+")",null);
    }
    // Stream bounded chunks into a private temporary file. No path comes from JS.
    public final class Files {
        private File tmp;
        private OutputStream stream;
        private boolean busy;
        private void close() {
            if(stream!=null)try {stream.close();}catch(IOException ignored){}
            stream=null;
        }
        synchronized void clear(){
            close();
            if(tmp!=null)tmp.delete();
            tmp=null; busy=false;
        }
        @JavascriptInterface public void startFolder(){
            batchFolder=null;
            runOnUiThread(()->{
                try {startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE),3);}
                catch(RuntimeException e){signal("null");}
            });
        }
        @JavascriptInterface public void endFolder(){batchFolder=null;}
        @JavascriptInterface public synchronized void batchFile(String name,boolean png){
            final Uri dir=batchFolder;
            if(busy||stream==null||dir==null||!new File(name).getName().equals(name)
               ||!name.endsWith(png?".png":".jpg")){
                clear();runOnUiThread(()->signal("null"));return;
            }
            busy=true;
            try {stream.close();stream=null;}
            catch(IOException e){clear();runOnUiThread(()->signal("null"));return;}
            new Thread(()->{
                try {
                    Uri uri=DocumentsContract.createDocument(getContentResolver(),dir,png?"image/png":"image/jpeg",name);
                    if(uri==null)throw new IOException();
                    copy(uri);
                }catch(Exception e){clear();runOnUiThread(()->signal("null"));}
            }).start();
        }
        @JavascriptInterface public boolean hasSpace(int bytes){
            long available=getCacheDir().getUsableSpace();
            return bytes>0 && (available==0 || available>=bytes);
        }
        @JavascriptInterface public synchronized void begin(){
            if(busy)return;
            clear();
            try{
                tmp=File.createTempFile("photo-", ".tmp",getCacheDir());
                stream=new BufferedOutputStream(new FileOutputStream(tmp));
            }catch(IOException e){clear();}
        }
        @JavascriptInterface public synchronized boolean append(String chunk){
            if(stream==null || busy || chunk.length()>262144)return false;
            try{
                if(tmp.length()>270000000)throw new IOException();
                stream.write(Base64.decode(chunk,Base64.NO_WRAP));
                return true;
            }catch(Exception e){clear();return false;}
        }
        @JavascriptInterface public synchronized void finish(String name,boolean png){
            if(busy || stream==null)return;
            busy=true;
            try {stream.close();stream=null;}
            catch(IOException e){clear();runOnUiThread(()->signal("null"));return;}
            runOnUiThread(()->{
                try {
                    Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(png?"image/png":"image/jpeg").putExtra(Intent.EXTRA_TITLE,new File(name).getName());
                    startActivityForResult(save,2);
                } catch(RuntimeException e){clear();signal("null");}
            });
        }
        synchronized void copy(Uri uri) {
            if(tmp==null)return;
            boolean ok=false;
            try(InputStream in=new FileInputStream(tmp);OutputStream out=getContentResolver().openOutputStream(uri,"w")){
                byte[] buf=new byte[65536];int n;
                while((n=in.read(buf))!=-1)out.write(buf,0,n);
                out.flush();
                ok=true;
            }catch(Exception ignored){ok=false;}
            clear();
            if(!ok && batchFolder!=null)try {DocumentsContract.deleteDocument(getContentResolver(),uri);}catch(Exception ignored){}
            String value=ok?"true":"null";
            runOnUiThread(()->signal(value));
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==3){
            if(result!=RESULT_OK||data==null||data.getData()==null){signal("false");return;}
            Uri tree=data.getData();
            new Thread(()->{
                try {
                    Uri parent=DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
                    String name="无限相册 "+UUID.randomUUID().toString().substring(0,8);
                    batchFolder=DocumentsContract.createDocument(getContentResolver(),parent,
                        DocumentsContract.Document.MIME_TYPE_DIR,name);
                    if(batchFolder==null)throw new IOException();
                    runOnUiThread(()->signal("\""+name+"\""));
                }catch(Exception e){runOnUiThread(()->signal("null"));}
            }).start();
        }else if(code==1 && picking!=null){
            Uri[] selection=null;
            if(result==RESULT_OK && data!=null){
                if(data.getClipData()!=null){
                    android.content.ClipData clip=data.getClipData();
                    selection=new Uri[clip.getItemCount()];
                    for(int i=0;i<selection.length;i++)selection[i]=clip.getItemAt(i).getUri();
                }else if(data.getData()!=null)selection=new Uri[]{data.getData()};
                if(selection!=null)for(Uri uri:selection)if(uri==null||!"content".equals(uri.getScheme())){selection=null;break;}
            }
            picking.onReceiveValue(selection);picking=null;
        }else if(code==2){
            if(result!=RESULT_OK||data==null||data.getData()==null){files.clear();signal("false");}
            else new Thread(()->files.copy(data.getData())).start();
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("if(document.querySelector('dialog[open]'))action('close');else if(review)action('backEdit');else if(page===3&&openFolder>=0)browseFolder(-1);else if(page!==0)go(0);else true",
            value->{if("true".equals(value))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){
        files.clear();
        web.destroy();
        super.onDestroy();
    }
}
