package cn.yiye.list;

import java.io.*;
import java.net.*;
import java.util.*;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import java.util.concurrent.*;
import java.util.function.Function;

/** Short-lived Wi-Fi room. All data stays on peers, the invite is a bearer secret. */
final class Room implements AutoCloseable {
    private static final SecureRandom random=new SecureRandom();
    private static final int LIMIT=2400000;
    private final ServerSocket listener;
    private final byte[] secret=bytes(16);
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final String invite;
    static byte[] bytes(int n){byte[] b=new byte[n];random.nextBytes(b);return b;}
    static boolean local(InetAddress a){return a instanceof Inet4Address && a.isSiteLocalAddress();}
    static InetAddress address() throws IOException {
        InetAddress other=null;
        for(NetworkInterface net:Collections.list(NetworkInterface.getNetworkInterfaces())){
            if(!net.isUp()||net.isLoopback())continue;
            for(InetAddress a:Collections.list(net.getInetAddresses())){
                if(!local(a))continue;
                if(net.getName().startsWith("wlan")||net.getName().startsWith("ap"))return a;
                if(!net.getName().startsWith("rmnet"))other=a;
            }
        }
        if(other==null)throw new IOException();
        return other;
    }
    String code(){return invite;}
    Room(InetAddress bind,Function<String,String> handler)throws IOException{
        listener=new ServerSocket(0,6,bind);
        invite=bind.getHostAddress()+":"+listener.getLocalPort()+"/"+Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        worker.execute(()->{
            while(!listener.isClosed()){
                try(Socket s=listener.accept()){
                    if(!local(s.getInetAddress()))continue;
                    s.setSoTimeout(5000);
                    byte[] challenge=bytes(24);
                    s.getOutputStream().write(challenge);
                    String request=receive(s,secret,challenge,0);
                    String reply=handler.apply(request);
                    if(!listener.isClosed())send(s,secret,challenge,1,reply);
                }catch(Exception ignored){/* incomplete or unauthenticated exchange */}
            }
        });
    }
    private static Cipher cipher(byte[] key,byte[] iv,byte[] challenge,int direction,int mode)throws Exception{
        Cipher aes=Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(mode,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));
        aes.updateAAD(challenge);
        aes.updateAAD(new byte[]{(byte)direction});
        return aes;
    }
    private static void send(Socket s,byte[] key,byte[] challenge,int direction,String value)throws Exception{
        byte[] iv=bytes(12), plain=value.getBytes(StandardCharsets.UTF_8);
        if(plain.length>LIMIT-16)throw new IOException();
        byte[] sealed=cipher(key,iv,challenge,direction,Cipher.ENCRYPT_MODE).doFinal(plain);
        DataOutputStream out=new DataOutputStream(s.getOutputStream());
        out.write(iv);out.writeInt(sealed.length);out.write(sealed);out.flush();
    }
    private static String receive(Socket s,byte[] key,byte[] challenge,int direction)throws Exception{
        DataInputStream in=new DataInputStream(s.getInputStream());
        byte[] iv=new byte[12];in.readFully(iv);
        int n=in.readInt();
        if(n<16||n>LIMIT)throw new IOException();
        byte[] sealed=new byte[n];in.readFully(sealed);
        return new String(cipher(key,iv,challenge,direction,Cipher.DECRYPT_MODE).doFinal(sealed),StandardCharsets.UTF_8);
    }
    static String exchange(String code,String data)throws Exception{
        if(!code.matches("[0-9.]{7,15}:[0-9]{4,5}/[a-zA-Z0-9_-]{22}"))throw new IOException();
        String[] parts=code.split("[:/]");
        InetAddress address=InetAddress.getByName(parts[0]);
        if(!local(address))throw new IOException();
        byte[] key=Base64.getUrlDecoder().decode(parts[2]);
        try(Socket s=new Socket()){
            s.connect(new InetSocketAddress(address,Integer.parseInt(parts[1])),3500);
            s.setSoTimeout(6500);
            byte[] challenge=new byte[24];
            new DataInputStream(s.getInputStream()).readFully(challenge);
            send(s,key,challenge,0,data);
            return receive(s,key,challenge,1);
        }
    }
    public void close(){
        try{listener.close();}catch(IOException ignored){}
        worker.shutdownNow();
    }
}
