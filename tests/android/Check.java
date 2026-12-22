package cn.yiye.tests;

import android.app.*;
import android.content.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.util.concurrent.*;

public class Check extends Instrumentation {
    private WebView web;
    @Override public void onCreate(Bundle args) {super.onCreate(args);start();}
    private WebView find(View view){
        if(view instanceof WebView)return (WebView)view;
        if(view instanceof ViewGroup){
            ViewGroup group=(ViewGroup)view;
            for(int i=0;i<group.getChildCount();i++){
                WebView w=find(group.getChildAt(i));
                if(w!=null)return w;
            }
        }
        return null;
    }
    private String js(String script) throws Exception{
        CompletableFuture<String> value=new CompletableFuture<>();
        runOnMainSync(()->web.evaluateJavascript(script,value::complete));
        return value.get(6,TimeUnit.SECONDS);
    }
    private static void require(boolean ok,String message){
        if(!ok)throw new AssertionError(message);
    }
    @Override public void onStart(){
        Bundle b=new Bundle();
        try{
            Context c=getTargetContext();
            Intent intent=c.getPackageManager().getLaunchIntentForPackage("cn.yiye.list");
            Activity activity=startActivitySync(intent);
            runOnMainSync(()->web=find(activity.getWindow().getDecorView()));
            for(int i=0;i<30 && !"true".equals(js("typeof taskForm==='function'"));i++)Thread.sleep(300);
            require("true".equals(js("typeof taskForm==='function'")),"App did not load: "+js("document.body.innerText"));
            js("document.querySelector('#enterApp')?.click()");
            require("true".equals(js("document.querySelector('.add').click();document.querySelector('dialog').open")),"Add");
            require("true".equals(js("document.querySelector('#title').value='Yiye test';document.querySelector('.primary').click();document.body.innerText.includes('Yiye test')")),"Task missing");
            require("true".equals(js("document.querySelector('.tick').click();document.querySelector('.done')!==null")),"Completion");
            js("document.querySelector('[data-act=undo]').click()");
            js("document.querySelector('[data-id=projects]').click();document.querySelector('[data-act=contest]').click();document.querySelector('#title').value='PCB '+Date.now();document.querySelector('.primary').click()");
            require("0".equals(js("document.querySelectorAll('.track').length")),"Competition tracks: "+js("document.body.innerText"));
            js("taskForm();document.querySelector('#title').value='A\\nB';document.querySelector('.primary').click();document.querySelector('.tick').click()");
            require("true".equals(js("document.querySelector('.summary').innerText.includes('1/2')")),"Progress");
            js("document.querySelector('.task').click();document.querySelector('#date').value='2099-08-20';document.querySelector('#time').value='12:30';document.querySelector('.primary').click()");
            require(new org.json.JSONArray(c.getSharedPreferences("alarms",0).getString("queue","[]")).length()==1,"UI alarm not scheduled");
            js("document.querySelector('.time').click();document.querySelector('#finish').click()");
            require("[]".equals(c.getSharedPreferences("alarms",0).getString("queue","")),"UI alarm not cancelled");
            String status=js("Yiye.status()");
            require(status.equals("\"ok\""),"Need exact alarm and notification permissions: "+status);
            NotificationManager nm=c.getSystemService(NotificationManager.class);
            nm.cancelAll();
            String at="Date.now()+8500";
            require("true".equals(js("Yiye.schedule(JSON.stringify([{id:'test1',title:'Cancelled',at:Date.now()+4000}]),false)")),"schedule");
            require("true".equals(js("Yiye.schedule(JSON.stringify([{id:'test2',title:'Test 2',at:"+at+"},{id:'test3',title:'Test 3',at:"+at+"}]),false)")),"replace");
            runOnMainSync(()->activity.moveTaskToBack(true));
            Thread.sleep(11500);
            android.service.notification.StatusBarNotification[] notes=nm.getActiveNotifications();
            java.util.Set<String> tags=new java.util.HashSet<>();
            for(android.service.notification.StatusBarNotification note:notes)
                if((note.getNotification().flags&Notification.FLAG_GROUP_SUMMARY)==0)tags.add(note.getTag());
            require(tags.size()==2&&tags.contains("test2")&&tags.contains("test3"),"Unexpected reminders "+tags);
            for(android.service.notification.StatusBarNotification note:notes)require(!"test1".equals(note.getTag()),"Cancelled notification");
            for(android.service.notification.StatusBarNotification note:notes){
                if("test2".equals(note.getTag()))note.getNotification().actions[1].actionIntent.send();
                if("test3".equals(note.getTag()))note.getNotification().actions[0].actionIntent.send();
            }
            Thread.sleep(1200);
            require("true".equals(js("JSON.parse(Yiye.reminderReport()).pending.some(t=>t.id==='test2'&&t.at>Date.now()+500000)")),"Snooze");
            require("true".equals(js("JSON.parse(Yiye.reminderReport()).done.some(t=>t.id==='test3')")),"Complete");
            js("Yiye.schedule('[]',false)");
            nm.cancelAll();
            b.putString("stream","PASS competition, UI alarm scheduling/cancellation, WebView, creation, completion, rescheduling and two background notifications");
            finish(Activity.RESULT_OK,b);
        }catch(Throwable ex){
            b.putString("stream","FAIL "+android.util.Log.getStackTraceString(ex));
            finish(Activity.RESULT_CANCELED,b);
        }
    }
}
