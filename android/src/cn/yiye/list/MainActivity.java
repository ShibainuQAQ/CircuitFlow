package cn.yiye.list;

import android.app.*;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.IOException;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String ROOT="https://yiye.invalid/";
    private WebView web;
    private PermissionRequest videoRequest;
    private void grantCamera(){
        PermissionRequest pending=videoRequest;
        videoRequest=null;
        if(pending==null)return;
        if(checkSelfPermission(android.Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)
            pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pending.deny();
    }
    private boolean ready;
    private String pendingId;
    private ValueCallback<Uri[]> picker;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Reminders.init(this);
        FrameLayout frame=new FrameLayout(this);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,windowInsets)->{
                android.graphics.Insets insets=windowInsets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
                v.setPadding(insets.left,insets.top,insets.right,insets.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web=new WebView(this);
        frame.addView(web);
        setContentView(frame);
        web.setBackgroundColor(0xfffdfdfa);
        WebSettings config=web.getSettings();
        config.setJavaScriptEnabled(true);
        config.setDomStorageEnabled(true);
        config.setAllowFileAccess(false);
        config.setAllowContentAccess(false);
        config.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.addJavascriptInterface(new Bridge(),"Yiye");
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request){
                String[] resources=request.getResources();
                Uri origin=request.getOrigin();
                if(!"https".equals(origin.getScheme())||!"yiye.invalid".equals(origin.getAuthority())||resources.length!=1||
                    !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])||videoRequest!=null){
                    request.deny();return;
                }
                videoRequest=request;
                if(checkSelfPermission(android.Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)grantCamera();
                else requestPermissions(new String[]{android.Manifest.permission.CAMERA},16);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){
                if(videoRequest==request)videoRequest=null;
            }
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> result,FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=result;
                try{
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),15);
                }catch(android.content.ActivityNotFoundException e){
                    picker=null;result.onReceiveValue(null);notice("未找到文件选择器");
                }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req) {
                String url=req.getUrl().toString();
                if(!url.startsWith(ROOT)&&"https".equals(req.getUrl().getScheme())&&
                    req.getUrl().getPath()!=null&&req.getUrl().getPath().matches("/(v1/rooms(/[a-zA-Z0-9_-]{32})?|v2/(status|teams(/[a-zA-Z0-9_-]{32}(/[a-z]+)?)?))"))return null;
                if(url.startsWith(ROOT)){
                    String name=url.substring(ROOT.length());
                    if(name.matches("[a-z]+[.](js|html|css|svg|png|webmanifest)")){
                        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(url));
                        if(name.endsWith(".js")) mime="application/javascript";
                        if(name.endsWith(".webmanifest")) mime="application/manifest+json";
                        try{return new WebResourceResponse(mime,"utf-8",getAssets().open(name));}
                        catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","utf-8",null);
            }
            @Override public void onPageFinished(WebView w,String url){ready=true;deliver();}
        });
        readIntent(getIntent());
        web.loadUrl(ROOT+"index.html");
    }

    private void readIntent(Intent intent){
        Uri data=intent.getData();
        if(data!=null&&"yiye".equals(data.getScheme())&&"task".equals(data.getHost())){
            pendingId=data.getLastPathSegment();
            deliver();
        }
    }
    private void deliver(){
        if(ready&&pendingId!=null){
            web.evaluateJavascript("window.openReminder("+JSONObject.quote(pendingId)+")",null);
            pendingId=null;
        }
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);
        if(ready && Intent.ACTION_MAIN.equals(intent.getAction()) && intent.hasCategory(Intent.CATEGORY_LAUNCHER)){
            web.evaluateJavascript("window.showWelcome()",null);
        }else readIntent(intent);}
    @Override protected void onResume(){super.onResume();refresh();}
    private void refresh(){if(ready)web.evaluateJavascript("window.statusChanged()",null);}
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        if(code==16)grantCamera();
        refresh();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.handleBack && window.handleBack()",handled->{
            if(!"true".equals(handled))moveTaskToBack(true);
        });
    }

    private String exportBody;
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==18){updates.install();return;}
        if(code==17){
            if(result!=RESULT_OK)return;
            Uri uri=data==null?null:data.getData();
            if(uri==null&&data!=null&&data.getClipData()!=null&&data.getClipData().getItemCount()>0)
                uri=data.getClipData().getItemAt(0).getUri();
            final Uri photo=uri;
            new Thread(()->{
                String encoded="";
                try{
                    if(photo==null||!"content".equals(photo.getScheme()))throw new IOException();
                    android.graphics.BitmapFactory.Options opts=new android.graphics.BitmapFactory.Options();
                    opts.inJustDecodeBounds=true;
                    try(java.io.InputStream in=getContentResolver().openInputStream(photo)){
                        android.graphics.BitmapFactory.decodeStream(in,null,opts);
                    }
                    if(opts.outWidth<=0||opts.outHeight<=0)throw new IOException();
                    opts.inSampleSize=1;
                    while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>1800)opts.inSampleSize*=2;
                    opts.inJustDecodeBounds=false;
                    try(java.io.InputStream in=getContentResolver().openInputStream(photo)){
                        android.graphics.Bitmap bmp=android.graphics.BitmapFactory.decodeStream(in,null,opts);
                        if(bmp==null)throw new IOException();
                        java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                        bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG,94,bytes);
                        bmp.recycle();
                        encoded=android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);
                    }
                }catch(Exception ignored){}
                final String value=encoded;
                runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.albumResult("+JSONObject.quote(value)+")",null);});
            }).start();
            return;
        }
        if(code==15 && picker!=null){
            Uri address=result==RESULT_OK && data!=null?data.getData():null;
            picker.onReceiveValue(address!=null && "content".equals(address.getScheme())?new Uri[]{address}:null);
            picker=null;
            return;
        }
        if(code!=14)return;
        final String contents=exportBody;
        exportBody=null;
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        final Uri dest=data.getData();
        new Thread(()->{
            try(java.io.OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
                if(contents==null||out==null)throw new IOException();
                out.write(contents.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }catch(Exception ex){notice("保存失败，请重试");return;}
            notice("文件已保存");
        }).start();
    }
    private void notice(String text){
        runOnUiThread(()->android.widget.Toast.makeText(this,text,android.widget.Toast.LENGTH_SHORT).show());
    }
    private volatile Room room;
    private final java.util.concurrent.ExecutorService client=java.util.concurrent.Executors.newSingleThreadExecutor();
    @Override protected void onDestroy(){
        super.onDestroy();
        if(room!=null)room.close();
        client.shutdownNow();
        web.destroy();
    }
    private String incoming(String data){
        java.util.concurrent.CompletableFuture<String> result=new java.util.concurrent.CompletableFuture<>();
        runOnUiThread(()->{
            if(isDestroyed()||room==null){result.complete("{}");return;}
            web.evaluateJavascript("window.receiveRoom("+JSONObject.quote(data)+")",result::complete);
        });
        try{return result.get(4,java.util.concurrent.TimeUnit.SECONDS);}
        catch(Exception ignored){return "{}";}
    }
    private final Updates updates=new Updates(this);
    public final class Bridge {
        @JavascriptInterface public void updateSettings(){runOnUiThread(()->updates.settings());}
        @JavascriptInterface public void checkOnOpen(){runOnUiThread(()->updates.onOpen());}
        @JavascriptInterface public void pickPhoto(){
            runOnUiThread(()->{
                String[] actions={android.provider.MediaStore.ACTION_PICK_IMAGES,Intent.ACTION_GET_CONTENT,Intent.ACTION_OPEN_DOCUMENT};
                for(String action:actions){
                    if(Build.VERSION.SDK_INT<33&&action.equals(android.provider.MediaStore.ACTION_PICK_IMAGES))continue;
                    try{
                        startActivityForResult(new Intent(action).setType("image/*"),17);
                        return;
                    }catch(android.content.ActivityNotFoundException|SecurityException ignored){}
                }
                notice("没有可用的相册，请粘贴邀请码");
            });
        }
        @JavascriptInterface public synchronized String startRoom(){
            try{
                if(room!=null)room.close();
                room=new Room(Room.address(),MainActivity.this::incoming);
                return room.code();
            }catch(Exception ignored){return "";}
        }
        @JavascriptInterface public synchronized void stopRoom(){
            if(room!=null)room.close();
            room=null;
        }
        @JavascriptInterface public void exchange(String code,String request,String ticket){
            client.execute(()->{
                String response;
                try{response=Room.exchange(code,request);}
                catch(Exception ex){response="{}";}
                final String answer=response;
                runOnUiThread(()->{
                    if(!isDestroyed())web.evaluateJavascript("window.roomReply("+JSONObject.quote(ticket)+","+JSONObject.quote(answer)+")",null);
                });
            });
        }
        @JavascriptInterface public void copyInvite(String text){
            runOnUiThread(()->{
                android.content.ClipboardManager clipboard=getSystemService(android.content.ClipboardManager.class);
                android.content.ClipData clip=android.content.ClipData.newPlainText("CircuitFlow",text);
                PersistableBundle extras=new PersistableBundle();
                extras.putBoolean("android.content.extra.IS_SENSITIVE",true);
                clip.getDescription().setExtras(extras);
                clipboard.setPrimaryClip(clip);
            });
        }

        @JavascriptInterface public String vault(String name,String value,boolean encrypt){
            return Vault.protect(name,value,encrypt);
        }
        @JavascriptInterface public void exportCsv(String file,String data){
            runOnUiThread(()->{
                Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(file.endsWith(".csv")?"text/csv":"application/json").putExtra(Intent.EXTRA_TITLE,file);
                exportBody=data;
                try{startActivityForResult(save,14);}
                catch(android.content.ActivityNotFoundException e){exportBody=null;notice("未找到文件选择器");}
            });
        }
        @JavascriptInterface public void feedback(){
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:shibainuqaq@gmail.com")));}
                catch(android.content.ActivityNotFoundException e){notice("未安装邮件应用，请长按邮箱地址复制");}
            });
        }
        @JavascriptInterface public void openLink(String url){
            Uri uri=Uri.parse(url);
            if(!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null)return;
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));}
                catch(android.content.ActivityNotFoundException e){notice("请先安装浏览器");}
            });
        }
        @JavascriptInterface public String status(){
            if(!Reminders.allowed(MainActivity.this))return "disabled";
            return Reminders.exact(MainActivity.this)?"ok":"inexact";
        }
        @JavascriptInterface public boolean schedule(String list,boolean ask){
            try{Reminders.replace(MainActivity.this,list);}
            catch(Exception e){return false;}
            if(ask && Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                runOnUiThread(()->requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},1));
            }
            return true;
        }
        @JavascriptInterface public boolean hasCompletions(){return Reminders.prefs(MainActivity.this).getBoolean("actions",false);}
        @JavascriptInterface public boolean watchTeam(String config){return TeamCheck.configure(MainActivity.this,config);}
        @JavascriptInterface public String reminderReport(){
            try{return Reminders.report(MainActivity.this);}catch(Exception e){return "";}
        }
        @JavascriptInterface public boolean testReminder(boolean later){
            if(!Reminders.allowed(MainActivity.this))return false;
            try{Reminders.test(MainActivity.this,later);return true;}catch(Exception e){return false;}
        }
        @JavascriptInterface public void settings(){ reminderSettings(status()); }
        @JavascriptInterface public void reminderSettings(String which){
            runOnUiThread(()->{
                Uri pkg=Uri.parse("package:"+getPackageName());
                Intent intent="battery".equals(which)?new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg):
                    "inexact".equals(which) && Build.VERSION.SDK_INT>=31
                    ?new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,pkg)
                    :new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());
                try{startActivity(intent);}
                catch(android.content.ActivityNotFoundException ex){startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg));}
            });
        }
    }
}
