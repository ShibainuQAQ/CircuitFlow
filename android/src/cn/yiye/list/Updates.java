package cn.yiye.list;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.Settings;
import android.widget.*;
import java.io.*;
import java.util.Arrays;

final class Updates {
    private final Activity app;
    private boolean busy,manual;
    private String pending;
    Updates(Activity app){this.app=app;}
    private SharedPreferences prefs(){return app.getSharedPreferences("updates",0);}
    private boolean alive(){return !app.isFinishing()&&!app.isDestroyed();}
    private void say(String s){Toast.makeText(app,s,Toast.LENGTH_LONG).show();}
    private PackageInfo current()throws Exception{return app.getPackageManager().getPackageInfo(app.getPackageName(),PackageManager.GET_SIGNATURES);}
    void daily(){
        long elapsed=System.currentTimeMillis()-prefs().getLong("last",0);
        if(!busy&&prefs().getBoolean("auto",true)&&(elapsed<0||elapsed>=86400000L))check(false);
    }
    void settings(){
        String v="";
        try{v=current().versionName;}catch(Exception ignored){}
        new AlertDialog.Builder(app).setTitle("软件更新 · "+v)
          .setMultiChoiceItems(new String[]{"每天联网检查新版本"},new boolean[]{prefs().getBoolean("auto",true)},
              (d,i,on)->prefs().edit().putBoolean("auto",on).apply())
          .setPositiveButton("立即检查",(d,i)->check(true)).setNegativeButton("关闭",null).show();
    }
    private void check(boolean requested){
        if(busy){manual|=requested;if(requested)say("正在检查或下载更新");return;}
        busy=true;manual=requested;
        if(requested)say("正在检查更新…");
        prefs().edit().putLong("last",System.currentTimeMillis()).apply();
        new Thread(()->{
            Releases r=Releases.latest();
            app.runOnUiThread(()->{
                busy=false;
                if(!alive())return;
                if(r==null){if(manual)say("未能核实发布信息，请稍后重试");return;}
                try{
                    if(Releases.compare(r.version,current().versionName)<=0){
                        if(manual)say("未发现更高版本");
                        return;
                    }
                }catch(Exception e){return;}
                if(!manual&&(!prefs().getBoolean("auto",true)||r.version.equals(prefs().getString("skip",""))))return;
                new AlertDialog.Builder(app).setTitle("发现新版本 "+r.version)
                    .setMessage("本次更新\n"+r.notes+"\n\n下载后将校验安装包，由系统确认安装。")
                    .setPositiveButton("立即更新",(d,i)->download(r))
                    .setNeutralButton("跳过此版",(d,i)->prefs().edit().putString("skip",r.version).apply())
                    .setNegativeButton("稍后提醒",null).show();
            });
        }).start();
    }
    private void verify(File file,String version)throws Exception{
        PackageInfo apk=app.getPackageManager().getPackageArchiveInfo(file.getPath(),PackageManager.GET_SIGNATURES);
        PackageInfo old=current();
        if(apk==null||!old.packageName.equals(apk.packageName)||!version.equals(apk.versionName)||
           apk.versionCode<=old.versionCode||old.signatures==null||old.signatures.length==0||
           !Arrays.equals(apk.signatures,old.signatures))throw new IOException();
    }
    private void download(Releases r){
        if(busy)return;
        busy=true;
        ProgressBar bar=new ProgressBar(app,null,android.R.attr.progressBarStyleHorizontal);
        bar.setIndeterminate(true);
        AlertDialog dialog=new AlertDialog.Builder(app).setTitle("下载 "+r.version).setView(bar).setCancelable(false)
            .setNegativeButton("隐藏",null).show();
        new Thread(()->{
            File temp=null;
            try{
                temp=File.createTempFile("update",".apk",app.getCacheDir());
                r.download(temp,p->app.runOnUiThread(()->{bar.setIndeterminate(p<0);if(p>=0)bar.setProgress(p);}));
                verify(temp,r.version);
                if(!temp.renameTo(UpdateFile.apk(app)))throw new IOException();
                app.runOnUiThread(()->{
                    if(!alive())return;
                    busy=false;dialog.dismiss();pending=r.version;
                    if(app.getPackageManager().canRequestPackageInstalls())install();
                    else new AlertDialog.Builder(app).setTitle("允许安装更新")
                        .setMessage("请在系统设置中允许一页清单安装应用，然后返回确认安装。")
                        .setPositiveButton("去设置",(d,i)->{
                            try{app.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+app.getPackageName())),18);}
                            catch(ActivityNotFoundException e){say("请在系统设置中允许安装应用");}
                        }).setNegativeButton("取消",null).show();
                });
            }catch(Exception e){
                if(temp!=null)temp.delete();
                app.runOnUiThread(()->{busy=false;if(alive()){dialog.dismiss();say("下载或校验失败，未安装更新");}});
            }
        }).start();
    }
    void install(){
        try{
            if(pending==null||!app.getPackageManager().canRequestPackageInstalls())return;
            verify(UpdateFile.apk(app),pending);
            pending=null;
            app.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.URI,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(Exception e){say("无法启动安装，请重新检查更新");}
    }
}
