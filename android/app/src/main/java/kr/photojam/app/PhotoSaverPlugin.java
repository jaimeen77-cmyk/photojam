package kr.photojam.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * 보정한 사진을 갤러리의 Pictures/포토잼 앨범에 저장한다.
 * 큰 사진도 메모리에 한꺼번에 올리지 않도록 조각으로 받고, 다 받은 뒤에만 갤러리에 보이게 한다.
 */
@CapacitorPlugin(name = "PhotoSaver")
public class PhotoSaverPlugin extends Plugin {

    private static class Job {
        Uri uri;
        OutputStream out;
    }

    private final Map<String, Job> jobs = new HashMap<>();

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    @PluginMethod
    public synchronized void begin(PluginCall call) {
        Job job = new Job();
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, call.getString("name", "포토잼.jpg"));
            String mime = call.getString("mime", "image/jpeg");
            boolean video = mime.startsWith("video/"); // 영상은 사진 자리에 넣을 수 없다. 갤러리에서는 Movies/포토잼 앨범으로 보인다
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/포토잼");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            job.uri = resolver().insert(video ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
            if (job.uri == null) throw new IOException("insert");
            job.out = resolver().openOutputStream(job.uri);
            if (job.out == null) throw new IOException("open");
            String id = UUID.randomUUID().toString();
            jobs.put(id, job);
            JSObject result = new JSObject();
            result.put("id", id);
            call.resolve(result);
        } catch (Exception e) {
            discard(job);
            call.reject("save-begin", e);
        }
    }

    @PluginMethod
    public synchronized void append(PluginCall call) {
        Job job = jobs.get(call.getString("id", ""));
        String data = call.getString("data");
        if (job == null || data == null) {
            call.reject("save-append");
            return;
        }
        try {
            job.out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("save-append", e);
        }
    }

    @PluginMethod
    public synchronized void finish(PluginCall call) {
        String id = call.getString("id", "");
        Job job = jobs.get(id);
        if (job == null) {
            call.reject("save-finish");
            return;
        }
        try {
            job.out.close();
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (resolver().update(job.uri, v, null, null) < 1) throw new IOException("publish");
            jobs.remove(id);
            call.resolve();
        } catch (Exception e) {
            call.reject("save-finish", e);
        }
    }

    @PluginMethod
    public synchronized void cancel(PluginCall call) {
        Job job = jobs.remove(call.getString("id", ""));
        if (job != null) discard(job);
        call.resolve();
    }

    private void discard(Job job) {
        try {
            if (job.out != null) job.out.close();
        } catch (IOException ignored) {}
        if (job.uri != null) resolver().delete(job.uri, null, null);
    }
}
