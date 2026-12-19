package cn.yiye.list;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class Vault {
    private static final String ALIAS="cn.yiye.list.session.v2";

    private static synchronized SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return gen.generateKey();
    }

    static String protect(String name,String value,boolean encrypt){
        try{
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            byte[] data=encrypt?value.getBytes(StandardCharsets.UTF_8):Base64.decode(value,Base64.NO_WRAP);
            if(encrypt)c.init(Cipher.ENCRYPT_MODE,key());
            else c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,data,0,12));
            c.updateAAD(name.getBytes(StandardCharsets.UTF_8));
            if(!encrypt)return new String(c.doFinal(data,12,data.length-12),StandardCharsets.UTF_8);
            byte[] iv=c.getIV(),body=c.doFinal(data);
            byte[] out=Arrays.copyOf(iv,iv.length+body.length);
            System.arraycopy(body,0,out,iv.length,body.length);
            return Base64.encodeToString(out,Base64.NO_WRAP);
        }catch(Exception ex){return null;}
    }
}
