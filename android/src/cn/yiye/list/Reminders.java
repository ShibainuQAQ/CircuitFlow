package cn.yiye.list;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.Build;
import org.json.*;

public final class Reminders extends BroadcastReceiver {
    static final String CHANNEL = "tasks";
    private static final String QUEUE = "queue";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    static void init(Context ctx) {
        NotificationChannel channel = new NotificationChannel(CHANNEL,"任务提醒",NotificationManager.IMPORTANCE_HIGH);
        ctx.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    static boolean exact(Context ctx) {
        return Build.VERSION.SDK_INT < 31 || ctx.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static boolean allowed(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel channel = nm.getNotificationChannel(CHANNEL);
        return nm.areNotificationsEnabled() && channel != null && channel.getImportance()!=NotificationManager.IMPORTANCE_NONE;
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences("alarms",Context.MODE_PRIVATE);
    }

    private static PendingIntent alarm(Context c,long at){
        Intent i=new Intent(c,Reminders.class);
        if(at!=0)i.setData(Uri.parse("yiye://alarm/"+at));
        return PendingIntent.getBroadcast(c,0,i,FLAGS);
    }
    private static JSONObject state(Context c)throws JSONException{
        SharedPreferences p=prefs(c);
        if(p.contains("records"))return new JSONObject(p.getString("records","{}"));
        return AlarmPlan.reconcile(new JSONObject(),new JSONArray(p.getString(QUEUE,"[]")),0,true);
    }
    static synchronized void replace(Context c,String json)throws JSONException{
        JSONObject old=state(c);
        JSONObject next=AlarmPlan.reconcile(old,new JSONArray(json),System.currentTimeMillis(),!prefs(c).contains("records"));
        // Newly assigned tasks can arrive before the WebView downloads the project.
        for(java.util.Iterator<String> it=old.keys();it.hasNext();){
            String id=it.next();
            JSONObject previous=old.getJSONObject(id);
            if(previous.has("background")&&prefs(c).contains("watch")&&!next.has(id)
                &&previous.optLong("background")>System.currentTimeMillis()-86400000L){
                next.put(id,previous);
                continue;
            }
            if(next.has(id))next.getJSONObject(id).remove("background");
            if(old.get(id)!=next.opt(id))c.getSystemService(NotificationManager.class).cancel(id,1);
        }
        apply(c,next);
    }
    private static void apply(Context c,JSONObject records)throws JSONException{
        long now=System.currentTimeMillis();
        SharedPreferences p=prefs(c);
        AlarmManager manager=c.getSystemService(AlarmManager.class);
        JSONArray queue=AlarmPlan.pending(records);
        boolean enabled=allowed(c);
        if(enabled)for(int j=0;j<queue.length();j++){
            JSONObject t=queue.getJSONObject(j);
            if(t.getLong("at")>now)break;
            try{notifyTask(c,t);t.put("sent",now);}
            catch(RuntimeException e){android.util.Log.w("Yiye","Notification unavailable");}
        }
        queue=AlarmPlan.pending(records);
        java.util.TreeSet<Long> times=AlarmPlan.times(queue,now);
        long test=p.getLong("test",0);
        if(test>now)times.add(test);
        else if(test>0){
            p.edit().remove("test").apply();
            if(enabled)test(c,false);
        }
        for(String key:p.getStringSet("registered",java.util.Collections.emptySet())){
            long at=Long.parseLong(key);
            if(!times.contains(at))manager.cancel(alarm(c,at));
        }
        manager.cancel(alarm(c,0));
        java.util.Set<String> keys=new java.util.HashSet<>();
        for(long at:times)keys.add(Long.toString(at));
        boolean actions=false;
        for(java.util.Iterator<String> it=records.keys();it.hasNext();)if(records.getJSONObject(it.next()).has("done"))actions=true;
        if(!p.edit().putBoolean("actions",actions).putString("records",records.toString()).putString(QUEUE,queue.toString())
            .putStringSet("registered",keys).commit())throw new IllegalStateException("storage");
        for(long at:times){
            PendingIntent pi=alarm(c,at);
            if(exact(c)){
                try{manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);continue;}
                catch(SecurityException ignored){}
            }
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);
        }
    }
    static synchronized void test(Context c,boolean later)throws JSONException{
        if(later){
            prefs(c).edit().putLong("test",System.currentTimeMillis()+60000).apply();
            apply(c,state(c));
        }else notifyTask(c,new JSONObject().put("title","测试通知 · 提醒通道可用").put("id","_test"));
    }
    static synchronized String report(Context c)throws JSONException{
        JSONObject records=state(c);
        JSONArray done=new JSONArray(),sent=new JSONArray();
        for(java.util.Iterator<String> it=records.keys();it.hasNext();){
            JSONObject row=records.getJSONObject(it.next());
            if(row.has("done"))done.put(row);
            if(row.has("sent"))sent.put(row);
        }
        return new JSONObject().put("pending",AlarmPlan.pending(records)).put("done",done).put("sent",sent)
            .put("exact",exact(c)).put("allowed",allowed(c))
            .put("battery",c.getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName())).toString();
    }
    static synchronized void updateAssigned(Context c,JSONObject config,JSONArray tasks)throws Exception{
        JSONObject records=state(c),before=config.getJSONObject("assigned"),after=new JSONObject();
        long now=System.currentTimeMillis();
        int count=0;
        for(int i=0;i<tasks.length();i++){
            JSONObject task=tasks.getJSONObject(i);
            String id=task.getString("id");
            if(!id.matches("[a-z0-9]{5,64}")||task.optBoolean("done")||!config.getString("mine").equals(task.optString("owner")))continue;
            if(!before.has(id))count++;
            long at=0;
            if(!task.optString("date").isEmpty()&&!task.optString("time").isEmpty()){
                java.time.LocalDate day=java.time.LocalDate.parse(task.getString("date"));
                if(task.optBoolean("previousDay"))day=day.minusDays(1);
                at=day.atTime(java.time.LocalTime.parse(task.getString("time"))).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli();
            }
            after.put(id,at);
            JSONObject prior=records.optJSONObject(id);
            if(prior!=null&&prior.has("done"))continue;
            if(at==0){if(before.has(id))records.remove(id);continue;}
            if(prior==null&&before.optLong(id)==at)continue;
            if(prior!=null&&prior.optLong("original")==at){prior.put("title",task.getString("title"));continue;}
            if(at>now-86400000L)records.put(id,new JSONObject().put("id",id).put("background",now)
                .put("local",java.time.Instant.ofEpochMilli(at).atZone(java.time.ZoneId.systemDefault()).toLocalDateTime().toString())
                .put("title",task.getString("title")).put("at",at).put("original",at));
        }
        for(java.util.Iterator<String> it=before.keys();it.hasNext();){
            String id=it.next();
            if(!after.has(id)&&records.has(id)&&!records.getJSONObject(id).optBoolean("done"))records.remove(id);
        }
        config.put("assigned",after);
        apply(c,records);
        if(count>0)notifyTask(c,new JSONObject().put("id","_team").put("title","新分配给你 "+count+" 项任务，打开同步"));
    }
    private static void notifyTask(Context c,JSONObject t)throws JSONException{
        String id=t.getString("id"),title=t.getString("title");
        Intent open=new Intent(c,MainActivity.class).setData(Uri.parse("yiye://task/"+id));
        Notification.Builder b=new Notification.Builder(c,CHANNEL)
            .setSmallIcon(R.drawable.notification).setColor(0xff20624f)
            .setContentTitle(t.has("at")&&System.currentTimeMillis()-t.optLong("at")>=60000?"补发提醒":"任务提醒")
            .setContentText(title).setStyle(new Notification.BigTextStyle().bigText(title))
            .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c,0,open,FLAGS));
        if(t.has("at")&&!id.startsWith("_")){
            String[] labels={"已完成","10 分钟后","1 小时后"};
            for(int n=0;n<3;n++){
                Intent action=new Intent(c,Reminders.class).setAction("task")
                    .setData(Uri.parse("yiye://action/"+id+"/"+t.getLong("at")+"/"+n));
                b.addAction(new Notification.Action.Builder(null,labels[n],PendingIntent.getBroadcast(c,0,action,FLAGS)).build());
            }
        }
        c.getSystemService(NotificationManager.class).notify(id,1,b.build());
    }
    @Override public void onReceive(Context c,Intent intent){
        synchronized(Reminders.class){
            init(c);
            try{
                JSONObject records=state(c);
                if(Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction()))
                    AlarmPlan.rezone(records,java.time.ZoneId.systemDefault());
                if("task".equals(intent.getAction())){
                    java.util.List<String> path=intent.getData().getPathSegments();
                    String id=path.get(0);
                    JSONObject t=records.optJSONObject(id);
                    if(t==null||!t.has("sent")||t.has("done")||!path.get(1).equals(t.optString("at")))return;
                    int action=Integer.parseInt(path.get(2));
                    if(action==0)t.put("done",true);
                    else{
                        t.remove("sent");
                        t.put("at",System.currentTimeMillis()+(action==1?600000:3600000));
                    }
                    c.getSystemService(NotificationManager.class).cancel(id,1);
                }
                apply(c,records);
            }catch(Exception e){android.util.Log.e("Yiye","Failed to refresh reminders",e);}
        }
    }
}
