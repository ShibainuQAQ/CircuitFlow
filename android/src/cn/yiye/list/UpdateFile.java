package cn.yiye.list;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

public final class UpdateFile extends ContentProvider {
    static final Uri URI=Uri.parse("content://cn.yiye.list.updates/CircuitFlow.apk");
    static File apk(Context context){return new File(context.getCacheDir(),"CircuitFlow.apk");}
    public boolean onCreate(){return true;}
    public String getType(Uri uri){return "application/vnd.android.package-archive";}
    public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        if(!URI.equals(uri)||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(apk(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    public Cursor query(Uri uri,String[] fields,String where,String[] args,String order){
        if(!URI.equals(uri))return null;
        File f=apk(getContext());
        MatrixCursor result=new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE});
        result.addRow(new Object[]{f.getName(),f.length()});
        return result;
    }
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues v,String w,String[] a){throw new UnsupportedOperationException();}
    public int delete(Uri u,String w,String[] a){throw new UnsupportedOperationException();}
}
