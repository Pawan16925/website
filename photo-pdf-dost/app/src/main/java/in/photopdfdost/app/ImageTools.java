package in.photopdfdost.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Memory-safe image decode, KB-target compression, rotate/crop/enhance. */
final class ImageTools {
    private ImageTools() {}

    /** Decode with sample size so huge photos never OOM; alpha flattened on white. */
    static Bitmap decodeSampled(Context ctx, Uri uri, int maxDim) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
            if (in == null) throw new Exception("Photo khul nahi payi");
            BitmapFactory.decodeStream(in, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw new Exception("Ye photo file sahi nahi lagti (corrupted?)");
        }
        int sample = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxDim) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        Bitmap bmp;
        try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
            bmp = BitmapFactory.decodeStream(in, null, opts);
        }
        if (bmp == null) throw new Exception("Photo padh nahi paye");
        return flatten(bmp);
    }

    static Bitmap flatten(Bitmap bmp) {
        if (!bmp.hasAlpha()) return bmp;
        Bitmap flat = Bitmap.createBitmap(bmp.getWidth(), bmp.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(flat);
        c.drawColor(Color.WHITE);
        c.drawBitmap(bmp, 0, 0, null);
        return flat;
    }

    /** Compress to at most kb kilobytes, shrinking dimensions only if needed. */
    static byte[] compressToKb(Bitmap src, int kb) {
        int maxBytes = kb * 1024;
        Bitmap cur = src;
        for (int attempt = 0; attempt < 12; attempt++) {
            int lo = 5, hi = 95, bestQ = -1;
            byte[] best = null;
            while (lo <= hi) {
                int mid = (lo + hi) / 2;
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                cur.compress(Bitmap.CompressFormat.JPEG, mid, bos);
                byte[] data = bos.toByteArray();
                if (data.length <= maxBytes) {
                    best = data;
                    bestQ = mid;
                    lo = mid + 1;
                } else {
                    hi = mid - 1;
                }
            }
            if (best != null && (bestQ >= 25 || attempt > 6)) return best;
            if (best != null && cur.getWidth() <= 320) return best;
            int nw = Math.max(200, (int) (cur.getWidth() * 0.8));
            int nh = Math.max(200, (int) (cur.getHeight() * 0.8));
            cur = Bitmap.createScaledBitmap(cur, nw, nh, true);
            if (best != null && attempt > 8) return best;
        }
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        cur.compress(Bitmap.CompressFormat.JPEG, 40, bos);
        return bos.toByteArray();
    }

    static byte[] toJpeg(Bitmap bmp, int quality) {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        bmp.compress(Bitmap.CompressFormat.JPEG, quality, bos);
        return bos.toByteArray();
    }

    static Bitmap rotate(Bitmap src, int degrees) {
        int d = ((degrees % 360) + 360) % 360;
        if (d == 0) return src;
        Matrix m = new Matrix();
        m.postRotate(d);
        return Bitmap.createBitmap(src, 0, 0, src.getWidth(), src.getHeight(), m, true);
    }

    /** Crop by inset fractions (0..0.45 each side). */
    static Bitmap cropInsets(Bitmap src, float left, float top, float right, float bottom) {
        int x = (int) (src.getWidth() * left);
        int y = (int) (src.getHeight() * top);
        int w = src.getWidth() - x - (int) (src.getWidth() * right);
        int h = src.getHeight() - y - (int) (src.getHeight() * bottom);
        w = Math.max(16, w);
        h = Math.max(16, h);
        x = Math.min(x, src.getWidth() - w);
        y = Math.min(y, src.getHeight() - h);
        return Bitmap.createBitmap(src, Math.max(0, x), Math.max(0, y), w, h);
    }

    /** Center-crop to an aspect ratio (w/h). */
    static Bitmap cropAspect(Bitmap src, float ratio) {
        float cur = (float) src.getWidth() / src.getHeight();
        int w = src.getWidth(), h = src.getHeight();
        if (cur > ratio) w = (int) (h * ratio);
        else h = (int) (w / ratio);
        int x = (src.getWidth() - w) / 2;
        int y = (src.getHeight() - h) / 2;
        return Bitmap.createBitmap(src, x, y, Math.max(16, w), Math.max(16, h));
    }

    /** Brightness (-100..100) and contrast (-100..100) via ColorMatrix. */
    static Bitmap enhance(Bitmap src, int brightness, int contrast) {
        if (brightness == 0 && contrast == 0) return src;
        float c = (100f + contrast) / 100f;
        float t = brightness * 1.2f + (1f - c) * 127.5f;
        ColorMatrix cm = new ColorMatrix(new float[]{
                c, 0, 0, 0, t,
                0, c, 0, 0, t,
                0, 0, c, 0, t,
                0, 0, 0, 1, 0});
        Bitmap out = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint p = new Paint();
        p.setColorFilter(new ColorMatrixColorFilter(cm));
        canvas.drawBitmap(src, 0, 0, p);
        return out;
    }
}
