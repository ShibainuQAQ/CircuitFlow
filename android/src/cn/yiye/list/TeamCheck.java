package cn.yiye.list;

import android.app.job.*;
import android.content.*;
import android.util.Base64;
import java.io.*;
import java.net.URL;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

// Only read assigned reminders. Foreground sync retains ownership of project merges.
public final class TeamCheck extends JobService {
    private static final int ID=817;
    private volatile Thread worker;
    static synchronized boolean configure(Context c,String value){
        SharedPreferences p=Reminders.prefs(c);
        JobScheduler js=c.getSystemService(JobScheduler.class);
        if(value.isEmpty()){
            p.edit().remove("watch").apply();
            js.cancel(ID);
            return true;
        }
        String box=Vault.protect("watch",value,true);
        if(box==null)return false;
        p.edit().putString("watch",box).apply();
        if(js.getPendingJob(ID)!=null)return true;
        return js.schedule(new JobInfo.Builder(ID,new ComponentName(c,TeamCheck.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
            .setPeriodic(15*60000L).build())==JobScheduler.RESULT_SUCCESS;
    }
    @Override public boolean onStartJob(JobParameters params){
        worker=new Thread(()->{
            try{check();}catch(Exception ignored){android.util.Log.w("Yiye","Team check deferred");}
            if(worker==Thread.currentThread())jobFinished(params,false);
        });
        worker.start();return true;
    }
    @Override public boolean onStopJob(JobParameters params){worker=null;return true;}
    private void check()throws Exception{
        SharedPreferences p=Reminders.prefs(this);
        String saved=p.getString("watch",null);
        if(saved==null||!Reminders.allowed(this))return;
        JSONObject r=new JSONObject(Vault.protect("watch",saved,false));
        URL url=new URL(r.getString("origin")+"/v2/teams/"+r.getString("remoteId"));
        HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(10000);conn.setReadTimeout(12000);
        conn.setRequestProperty("Authorization","Bearer "+r.getString("access"));
        conn.setRequestProperty("If-None-Match","\""+r.getLong("rev")+"\"");
        ByteArrayOutputStream body=new ByteArrayOutputStream();
        try{
            if(conn.getResponseCode()==403){
                synchronized(TeamCheck.class){if(saved.equals(p.getString("watch",null)))configure(this,"");}
                return;
            }
            try(InputStream in=conn.getInputStream()){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){body.write(buf,0,n);if(body.size()>3300000)return;}
            }
        }finally{conn.disconnect();}
        JSONObject response=new JSONObject(body.toString("UTF-8"));
        if(!response.has("box")||response.getLong("rev")<=r.getLong("rev"))return;
        byte[] bytes=Base64.decode(response.getString("box"),Base64.DEFAULT);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(Base64.decode(r.getString("secret"),Base64.DEFAULT),"AES"),new GCMParameterSpec(128,bytes,0,12));
        JSONObject project=new JSONObject(new String(cipher.doFinal(bytes,12,bytes.length-12),"UTF-8"));
        if(!project.getString("id").equals(r.getString("id")))return;
        synchronized(TeamCheck.class){
            if(worker!=Thread.currentThread()||!saved.equals(p.getString("watch",null)))return;
            Reminders.updateAssigned(this,r,project.getJSONArray("tasks"));
            r.put("rev",response.getLong("rev"));
            String box=Vault.protect("watch",r.toString(),true);
            if(box!=null)p.edit().putString("watch",box).apply();
        }
    }
}
