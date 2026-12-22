package cn.yiye.list;
import org.json.*;

public class AlarmPlanTest {
    static JSONObject task(String id,long at)throws Exception{
        return new JSONObject().put("id",id).put("at",at).put("title",id);
    }
    public static void main(String[] args)throws Exception{
        long now=100000000L;
        JSONArray input=new JSONArray().put(task("late",now-60000)).put(task("a",now+100))
            .put(task("b",now+100)).put(task("c",now+200));
        JSONObject first=AlarmPlan.reconcile(new JSONObject(),input,now,true);
        assert AlarmPlan.pending(first).length()==3;
        assert AlarmPlan.times(AlarmPlan.pending(first),now).size()==2;
        JSONObject due=AlarmPlan.reconcile(first,input,now+150,false);
        assert due.has("a") && due.has("b");
        due.getJSONObject("a").put("sent",now+150);
        due.getJSONObject("b").put("at",now+600000);
        JSONObject again=AlarmPlan.reconcile(due,input,now+180,false);
        assert again.getJSONObject("a").has("sent");
        assert again.getJSONObject("b").getLong("at")==now+600000;
        assert AlarmPlan.pending(again).length()==2;
        again.getJSONObject("c").put("done",true);
        assert AlarmPlan.pending(again).length()==1;
        JSONObject edited=AlarmPlan.reconcile(again,new JSONArray().put(task("a",now+10000)),now,false);
        assert edited.length()==1 && !edited.getJSONObject("a").has("sent");
        edited.getJSONObject("a").put("local","2026-12-31T20:00");
        AlarmPlan.rezone(edited,java.time.ZoneId.of("Asia/Shanghai"));
        assert edited.getJSONObject("a").getLong("at")==java.time.Instant.parse("2026-12-31T12:00:00Z").toEpochMilli();
        JSONArray many=new JSONArray();
        for(int i=1;i<=90;i++)many.put(task("t"+i,now+i));
        assert AlarmPlan.times(many,now).size()==64;
        assert AlarmPlan.times(many,now+64).size()==26;
        System.out.println("PASS reminder recovery, deduplication, snooze, cancellation and rolling window");
    }
}
