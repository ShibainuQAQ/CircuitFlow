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

    // Schedule only the nearest time. All tasks at that time share a single wake-up.
    static synchronized void replace(Context ctx,String json) throws JSONException {
        JSONArray queue = new JSONArray(json);
        if(!prefs(ctx).edit().putString(QUEUE,json).commit()) throw new IllegalStateException("storage");
        AlarmManager manager = ctx.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(ctx,0,new Intent(ctx,Reminders.class),FLAGS);
        if(queue.length()==0) {
            manager.cancel(alarm);
            return;
        }
        long when = queue.getJSONObject(0).getLong("at");
        if(exact(ctx)) {
            try {
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,alarm);
                return;
            } catch(SecurityException ignored) { /* access changed while scheduling */ }
        }
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,alarm);
    }

    private static void notifyTask(Context ctx,JSONObject task) throws JSONException {
        String id=task.getString("id");
        Intent open = new Intent(ctx,MainActivity.class).setData(Uri.parse("yiye://task/"+id));
        PendingIntent tap = PendingIntent.getActivity(ctx,0,open,FLAGS);
        String title=task.getString("title");
        Notification note=new Notification.Builder(ctx,CHANNEL)
            .setSmallIcon(R.drawable.notification).setColor(0xff20624f)
            .setContentTitle("任务提醒").setContentText(title)
            .setStyle(new Notification.BigTextStyle().bigText(title))
            .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
            .setContentIntent(tap).build();
        ctx.getSystemService(NotificationManager.class).notify(id,1,note);
    }

    @Override public void onReceive(Context ctx,Intent intent) {
        synchronized(Reminders.class) {
            init(ctx);
            try {
                JSONArray queue=new JSONArray(prefs(ctx).getString(QUEUE,"[]"));
                JSONArray pending=new JSONArray();
                long now=System.currentTimeMillis();
                for(int i=0;i<queue.length();i++){
                    JSONObject task=queue.getJSONObject(i);
                    if(task.getLong("at")>now) pending.put(task);
                    else if(allowed(ctx)) notifyTask(ctx,task);
                }
                replace(ctx,pending.toString());
            } catch(JSONException ex) {
                android.util.Log.e("Yiye","Invalid local queue",ex);
            }
        }
    }
}
