package cn.yiye.list;
import org.json.*;
import java.io.*;
import java.nio.file.*;
import java.util.Arrays;

public class ReleasesTest {
    public static void main(String[] args)throws Exception {
        if(Releases.compare("1.10.0","1.9.9")<=0||Releases.compare("1.3.1","1.3.1")!=0)throw new AssertionError();
        for(String tag:new String[]{"v1.3.1","v1.3.1-beta","../a"}){
            JSONObject j=new JSONObject().put("tag_name",tag).put("assets",new JSONArray());
            try{new Releases(j,0);throw new AssertionError();}catch(IOException expected){}
        }
        if(args.length>0){
            Releases r=Releases.latest();
            if(r==null||!r.version.equals(args[0]))throw new AssertionError("release missing");
            File file=File.createTempFile("release-test",".apk");
            try{
                r.download(file,null);
                if(!Arrays.equals(Files.readAllBytes(file.toPath()),Files.readAllBytes(Paths.get(args[1]))))throw new AssertionError();
                System.out.println("Verified "+r.version+" Gitee="+(r.hashes[0]!=null)+" GitHub="+(r.hashes[1]!=null));
            }finally{file.delete();}
        }
        System.out.println("PASS release checks");
    }
}
