package in.photopdfdost.app;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Saving to Downloads (scoped storage via MediaStore on API 29+), the recent
 * files registry (only files this app created), and share/rename/delete.
 * Nothing is uploaded anywhere; the registry lives in SharedPreferences.
 */
final class FileStore {
    private FileStore() {}

    static final String PREFS = "photo_pdf_dost";
    private static final String KEY_RECENT = "recent_files_v2";
    private static final int MAX_RECENT = 100;

    static class Recent {
        String uri;
        String name;
        String mime;
        long time;
        Recent(String uri, String name, String mime, long time) {
            this.uri = uri; this.name = name; this.mime = mime; this.time = time;
        }
    }

    static String stamp() {
        return new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
    }

    /** Save bytes into Downloads and register in recents. Returns the content Uri. */
    static Uri save(Context ctx, String name, String mime, byte[] data) throws Exception {
        Uri uri;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            cv.put(MediaStore.Downloads.IS_PENDING, 1);
            uri = ctx.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) throw new Exception("Save nahi ho paya");
            try (OutputStream os = ctx.getContentResolver().openOutputStream(uri)) {
                if (os == null) throw new Exception("Save nahi ho paya");
                os.write(data);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            ctx.getContentResolver().update(uri, done, null, null);
        } else {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream os = new FileOutputStream(f)) {
                os.write(data);
            }
            uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
        }
        addRecent(ctx, uri, name, mime);
        return uri;
    }

    /** Copy a stream (e.g. ML Kit scanner PDF from cache) into Downloads. */
    static Uri saveStream(Context ctx, String name, String mime, InputStream in) throws Exception {
        java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return save(ctx, name, mime, bos.toByteArray());
    }

    static void addRecent(Context ctx, Uri uri, String name, String mime) {
        List<Recent> list = recents(ctx);
        list.removeIf(r -> r.uri.equals(uri.toString()));
        list.add(0, new Recent(uri.toString(), name, mime, System.currentTimeMillis()));
        while (list.size() > MAX_RECENT) list.remove(list.size() - 1);
        persist(ctx, list);
    }

    static List<Recent> recents(Context ctx) {
        List<Recent> out = new ArrayList<>();
        String raw = prefs(ctx).getString(KEY_RECENT, "");
        if (raw == null || raw.isEmpty()) return out;
        for (String line : raw.split("\n")) {
            String[] p = line.split("\t", -1);
            if (p.length == 4) {
                long t = 0;
                try { t = Long.parseLong(p[3]); } catch (Exception ignored) {}
                out.add(new Recent(p[0], p[1], p[2], t));
            }
        }
        return out;
    }

    private static void persist(Context ctx, List<Recent> list) {
        StringBuilder sb = new StringBuilder();
        for (Recent r : list) {
            String safeName = r.name.replace("\t", " ").replace("\n", " ");
            sb.append(r.uri).append('\t').append(safeName).append('\t')
                    .append(r.mime).append('\t').append(r.time).append('\n');
        }
        prefs(ctx).edit().putString(KEY_RECENT, sb.toString()).apply();
    }

    static void removeRecent(Context ctx, String uri) {
        List<Recent> list = recents(ctx);
        list.removeIf(r -> r.uri.equals(uri));
        persist(ctx, list);
    }

    static void clearRecents(Context ctx) {
        prefs(ctx).edit().remove(KEY_RECENT).apply();
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String displayName(Context ctx, Uri uri) {
        try (Cursor c = ctx.getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception ignored) {}
        String seg = uri.getLastPathSegment();
        return seg == null ? "file" : seg;
    }

    static long sizeOf(Context ctx, Uri uri) {
        try (Cursor c = ctx.getContentResolver().query(uri,
                new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) {}
        return -1;
    }

    static String humanSize(long bytes) {
        if (bytes < 0) return "";
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return (bytes / 1024) + " KB";
        return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
    }

    static boolean rename(Context ctx, Recent r, String newName) {
        try {
            Uri uri = Uri.parse(r.uri);
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, newName);
            int rows = ctx.getContentResolver().update(uri, cv, null, null);
            if (rows > 0) {
                List<Recent> list = recents(ctx);
                for (Recent x : list) if (x.uri.equals(r.uri)) x.name = newName;
                persist(ctx, list);
                return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    static boolean delete(Context ctx, Recent r) {
        boolean ok = false;
        try {
            ok = ctx.getContentResolver().delete(Uri.parse(r.uri), null, null) > 0;
        } catch (Exception ignored) {}
        removeRecent(ctx, r.uri);
        return ok;
    }

    static void share(Context ctx, Uri uri, String mime) {
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType(mime == null ? "*/*" : mime);
        i.putExtra(Intent.EXTRA_STREAM, uri);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        ctx.startActivity(Intent.createChooser(i, "Share karo"));
    }

    static void open(Context ctx, Uri uri, String mime) {
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, mime == null ? "*/*" : mime);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(Intent.createChooser(i, "File kholo"));
    }
}
