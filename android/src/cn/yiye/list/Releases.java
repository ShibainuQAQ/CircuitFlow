package cn.yiye.list;

import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class Releases {
    static final String[] API={"https://gitee.com/api/v5/repos/shibainu1145/circuit-flow/releases/latest",
        "https://api.github.com/repos/ShibainuQAQ/CircuitFlow/releases/latest"};
    static final String[] WEB={"https://gitee.com/shibainu1145/circuit-flow","https://github.com/ShibainuQAQ/CircuitFlow"};
    final String version,notes;
    final String[] hashes=new String[2];
    Releases(JSONObject data,int source)throws Exception{
        String tag=data.getString("tag_name");
        if(!tag.matches("v[0-9]{1,6}[.][0-9]{1,6}[.][0-9]{1,6}")||data.optBoolean("draft")||data.optBoolean("prerelease"))throw new IOException();
        version=tag.substring(1);
        String body=data.optString("body","");
        String summary=body.replaceFirst("(?s)^.*?## 主要更新","").split("(?m)^## |SHA-256")[0].replace("**","").replace("`","").trim();
        notes=summary.length()>480?summary.substring(0,480)+"…":summary;
        JSONArray assets=data.getJSONArray("assets");
        for(int i=0;i<assets.length();i++){
            JSONObject asset=assets.getJSONObject(i);
            if(!filename().equals(asset.optString("name")))continue;
            String digest=asset.optString("digest","").replaceFirst("^sha256:","");
            if(!digest.matches("(?i)[a-f0-9]{64}")){
                Matcher m=Pattern.compile(Pattern.quote(filename())+"(?s:.{0,140}?)\\b([a-fA-F0-9]{64})\\b").matcher(body);
                if(!m.find())throw new IOException();
                digest=m.group(1);
            }
            hashes[source]=digest;
            return;
        }
        throw new IOException();
    }
    String filename(){return "CircuitFlow-"+version+".apk";}
    static int compare(String a,String b){
        String[] x=a.split("[.]"),y=b.split("[.]");
        for(int i=0;i<3;i++){
            int diff=Integer.parseInt(x[i])-Integer.parseInt(y[i]);
            if(diff!=0)return diff;
        }
        return 0;
    }
    interface Progress{void show(int percent);}
    static void read(String url,OutputStream out,int max,Progress progress)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try{
            c.setRequestProperty("User-Agent","CircuitFlow-Android");
            c.setConnectTimeout(6000);c.setReadTimeout(12000);
            if(c.getResponseCode()!=200)throw new IOException();
            int size=c.getContentLength(),total=0;
            if(size>max)throw new IOException();
            try(InputStream in=c.getInputStream()){
                byte[] buf=new byte[16384];int n;
                while((n=in.read(buf))!=-1){
                    total+=n;
                    if(total>max)throw new IOException();
                    out.write(buf,0,n);
                    if(progress!=null)progress.show(size>0?(int)(100L*total/size):-1);
                }
            }
        }finally{c.disconnect();}
    }
    static Releases latest(){
        Releases best=null;
        for(int i=0;i<API.length;i++){
            try{
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                read(API[i],out,1048576,null);
                Releases r=new Releases(new JSONObject(out.toString("UTF-8")),i);
                if(best==null||compare(r.version,best.version)>0)best=r;
                else if(best.version.equals(r.version)){
                    if(!r.hashes[i].equalsIgnoreCase(best.hashes[0]))return null;
                    best.hashes[i]=r.hashes[i];
                }
            }catch(Exception ignored){}
        }
        return best;
    }
    void download(File file,Progress progress)throws Exception{
        String expected=hashes[0]!=null?hashes[0]:hashes[1];
        for(String base:WEB){
            try{
                MessageDigest sha=MessageDigest.getInstance("SHA-256");
                try(OutputStream out=new java.security.DigestOutputStream(new FileOutputStream(file),sha)){
                    read(base+"/releases/download/v"+version+"/"+filename(),out,64*1024*1024,progress);
                }
                StringBuilder hex=new StringBuilder();
                for(byte b:sha.digest())hex.append(String.format(java.util.Locale.US,"%02x",b&255));
                if(expected.equalsIgnoreCase(hex.toString()))return;
            }catch(Exception ignored){}
            file.delete();
        }
        throw new IOException();
    }
}
