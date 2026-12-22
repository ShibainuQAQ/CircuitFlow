package cn.yiye.list;

import org.json.*;
import java.util.*;

final class AlarmPlan {
    // One record per active task. A snooze changes at, never the original occurrence.
    static JSONObject reconcile(JSONObject old,JSONArray input,long now,boolean first) throws JSONException {
        JSONObject result=new JSONObject();
        for(int i=0;i<input.length();i++){
            JSONObject task=input.getJSONObject(i);
            String id=task.getString("id");
            long at=task.getLong("at");
            JSONObject prior=old.optJSONObject(id);
            if(prior!=null && prior.optLong("original",prior.optLong("at"))==at){
                prior.put("title",task.getString("title"));
                if(task.has("local"))prior.put("local",task.getString("local"));
                result.put(id,prior);
            }else if(at>now-86400000L){
                if(first&&at<=now)task.put("historical",true);
                result.put(id,task.put("original",at));
            }
        }
        return result;
    }
    static void rezone(JSONObject state,java.time.ZoneId zone)throws JSONException{
        for(Iterator<String> it=state.keys();it.hasNext();){
            JSONObject t=state.getJSONObject(it.next());
            if(!t.has("local"))continue;
            long at=java.time.LocalDateTime.parse(t.getString("local")).atZone(zone).toInstant().toEpochMilli();
            if(t.optLong("original")==t.optLong("at"))t.put("at",at);
            t.put("original",at);
        }
    }
    static JSONArray pending(JSONObject state) throws JSONException {
        List<JSONObject> list=new ArrayList<>();
        for(Iterator<String> it=state.keys();it.hasNext();){
            JSONObject t=state.getJSONObject(it.next());
            if(!t.has("historical")&&!t.has("sent")&&!t.has("done"))list.add(t);
        }
        list.sort(Comparator.comparingLong(x->x.optLong("at")));
        return new JSONArray(list);
    }
    static TreeSet<Long> times(JSONArray list,long now) throws JSONException {
        TreeSet<Long> times=new TreeSet<>();
        for(int i=0;i<list.length()&&times.size()<64;i++){
            long at=list.getJSONObject(i).getLong("at");
            if(at>now)times.add(at);
        }
        return times;
    }
}
