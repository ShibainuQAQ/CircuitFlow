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
    private boolean ready;
    private String pendingId;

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
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req) {
                String url=req.getUrl().toString();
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
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);readIntent(intent);}
    @Override protected void onResume(){super.onResume();refresh();}
    private void refresh(){if(ready)web.evaluateJavascript("window.statusChanged()",null);}
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] grants){
        super.onRequestPermissionsResult(code,names,grants);
        refresh();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.handleBack && window.handleBack()",handled->{
            if(!"true".equals(handled))moveTaskToBack(true);
        });
    }

    public final class Bridge {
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
        @JavascriptInterface public void settings(){
            runOnUiThread(()->{
                Uri pkg=Uri.parse("package:"+getPackageName());
                Intent intent="inexact".equals(status()) && Build.VERSION.SDK_INT>=31
                    ?new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,pkg)
                    :new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());
                try{startActivity(intent);}
                catch(android.content.ActivityNotFoundException ex){startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,pkg));}
            });
        }
    }
}
