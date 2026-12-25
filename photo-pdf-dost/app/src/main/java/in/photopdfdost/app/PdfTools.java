package in.photopdfdost.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import com.tom_roush.pdfbox.multipdf.PDFMergerUtility;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission;
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException;
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * All PDF work, on-device only.
 * Structure edits (merge/split/pages/password) use PDFBox-Android (Apache 2.0)
 * so text stays text. Rendering/compress/photo-to-PDF use Android PdfRenderer
 * and PdfDocument. Every method is blocking: call from a background thread.
 */
final class PdfTools {
    private PdfTools() {}

    private static volatile boolean pdfBoxReady = false;

    static void init(Context ctx) {
        if (!pdfBoxReady) {
            PDFBoxResourceLoader.init(ctx.getApplicationContext());
            pdfBoxReady = true;
        }
    }

    static class PageOp {
        int index;        // original 0-based page index
        int rotation;     // extra rotation degrees (0/90/180/270)
        boolean deleted;
        PageOp(int index) { this.index = index; }
    }

    // ---------- reading ----------
    static byte[] readAll(Context ctx, Uri uri) throws Exception {
        try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
            if (in == null) throw new Exception("File khul nahi payi");
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toByteArray();
        }
    }

    private static PDDocument load(Context ctx, Uri uri, String password) throws Exception {
        init(ctx);
        byte[] data = readAll(ctx, uri);
        try {
            if (password == null || password.isEmpty()) return PDDocument.load(data);
            return PDDocument.load(data, password);
        } catch (InvalidPasswordException e) {
            throw new Exception("Password galat hai ya PDF password-protected hai. "
                    + "Sahi password dalo, ya pehle 'Password Hatao' tool se unlock karo.");
        } catch (Exception e) {
            throw new Exception("PDF padh nahi paye — file corrupted ho sakti hai. ("
                    + e.getMessage() + ")");
        }
    }

    private static byte[] save(PDDocument doc) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        doc.save(bos);
        return bos.toByteArray();
    }

    static int pageCountPdfBox(Context ctx, Uri uri) throws Exception {
        try (PDDocument doc = load(ctx, uri, null)) {
            return doc.getNumberOfPages();
        }
    }

    // ---------- merge ----------
    static byte[] merge(Context ctx, List<Uri> uris) throws Exception {
        if (uris.size() < 2) throw new Exception("Kam se kam 2 PDF chuno");
        PDFMergerUtility merger = new PDFMergerUtility();
        PDDocument dest = null;
        List<PDDocument> opened = new ArrayList<>();
        try {
            for (Uri uri : uris) {
                PDDocument doc = load(ctx, uri, null);
                opened.add(doc);
                if (dest == null) dest = doc;
                else merger.appendDocument(dest, doc);
            }
            return save(dest);
        } finally {
            for (PDDocument d : opened) {
                try { d.close(); } catch (Exception ignored) {}
            }
        }
    }

    // ---------- split by page range (1-based, inclusive) ----------
    static byte[] split(Context ctx, Uri uri, int fromPage, int toPage) throws Exception {
        try (PDDocument src = load(ctx, uri, null);
             PDDocument out = new PDDocument()) {
            int total = src.getNumberOfPages();
            int from = Math.max(1, fromPage);
            int to = Math.min(total, toPage);
            if (from > to) throw new Exception("Page range galat hai. PDF me kul " + total + " page hain.");
            for (int i = from - 1; i < to; i++) {
                out.importPage(src.getPage(i));
            }
            return save(out);
        }
    }

    // ---------- rotate / delete / reorder ----------
    static byte[] applyPageOps(Context ctx, Uri uri, List<PageOp> ops) throws Exception {
        try (PDDocument src = load(ctx, uri, null);
             PDDocument out = new PDDocument()) {
            int kept = 0;
            for (PageOp op : ops) {
                if (op.deleted) continue;
                PDPage original = src.getPage(op.index);
                PDPage imported = out.importPage(original);
                int rot = ((original.getRotation() + op.rotation) % 360 + 360) % 360;
                imported.setRotation(rot);
                kept++;
            }
            if (kept == 0) throw new Exception("Saare page delete kar diye — kam se kam 1 page rakho.");
            return save(out);
        }
    }

    // ---------- password protect / remove ----------
    static byte[] protect(Context ctx, Uri uri, String password) throws Exception {
        if (password == null || password.length() < 4) {
            throw new Exception("Password kam se kam 4 character ka rakho.");
        }
        try (PDDocument doc = load(ctx, uri, null)) {
            AccessPermission ap = new AccessPermission();
            ap.setCanPrint(true);
            StandardProtectionPolicy policy =
                    new StandardProtectionPolicy(password, password, ap);
            policy.setEncryptionKeyLength(128);
            doc.protect(policy);
            return save(doc);
        }
    }

    /** Only works with the correct password supplied by the owner of the file. */
    static byte[] removePassword(Context ctx, Uri uri, String password) throws Exception {
        if (password == null || password.isEmpty()) {
            throw new Exception("PDF ka current password dalo.");
        }
        try (PDDocument doc = load(ctx, uri, password)) {
            doc.setAllSecurityToBeRemoved(true);
            return save(doc);
        }
    }

    // ---------- photo(s) to PDF ----------
    // pageSize: 0=A4 (595x842), 1=Letter (612x792); landscape swaps w/h.
    // marginPt: 0 / 18 / 36. quality: 0=chhota, 1=medium, 2=best.
    static byte[] photosToPdf(Context ctx, List<Uri> photos, int pageSize,
                              boolean landscape, int marginPt, int quality) throws Exception {
        int pageW = pageSize == 1 ? 612 : 595;
        int pageH = pageSize == 1 ? 792 : 842;
        if (landscape) { int t = pageW; pageW = pageH; pageH = t; }
        int maxDim = quality == 0 ? 900 : quality == 1 ? 1400 : 2000;
        int jpegQ = quality == 0 ? 60 : quality == 1 ? 80 : 92;

        PdfDocument doc = new PdfDocument();
        try {
            for (int i = 0; i < photos.size(); i++) {
                Bitmap bmp = ImageTools.decodeSampled(ctx, photos.get(i), maxDim);
                // JPEG round-trip controls embedded size/quality
                byte[] jpg = ImageTools.toJpeg(bmp, jpegQ);
                Bitmap small = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
                if (small != null) bmp = small;
                PdfDocument.PageInfo info =
                        new PdfDocument.PageInfo.Builder(pageW, pageH, i + 1).create();
                PdfDocument.Page page = doc.startPage(info);
                Canvas c = page.getCanvas();
                c.drawColor(Color.WHITE);
                int availW = pageW - marginPt * 2;
                int availH = pageH - marginPt * 2;
                float scale = Math.min((float) availW / bmp.getWidth(),
                        (float) availH / bmp.getHeight());
                int w = Math.max(1, (int) (bmp.getWidth() * scale));
                int h = Math.max(1, (int) (bmp.getHeight() * scale));
                int x = (pageW - w) / 2, y = (pageH - h) / 2;
                c.drawBitmap(bmp, null, new Rect(x, y, x + w, y + h),
                        new Paint(Paint.FILTER_BITMAP_FLAG));
                doc.finishPage(page);
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            doc.writeTo(bos);
            return bos.toByteArray();
        } finally {
            doc.close();
        }
    }

    // ---------- PDF compress (render + JPEG re-encode; scan PDFs ke liye best) ----------
    static byte[] compress(Context ctx, Uri uri, int qualityChoice) throws Exception {
        float scale = qualityChoice == 0 ? 1.0f : qualityChoice == 1 ? 1.5f : 2.0f;
        int quality = qualityChoice == 0 ? 55 : qualityChoice == 1 ? 70 : 82;
        ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(uri, "r");
        if (fd == null) throw new Exception("PDF khul nahi payi");
        PdfRenderer renderer;
        try {
            renderer = new PdfRenderer(fd);
        } catch (Exception e) {
            fd.close();
            throw new Exception("PDF khul nahi payi — password-protected ya corrupted ho sakti hai. "
                    + "Pehle 'Password Hatao' tool try karo.");
        }
        PdfDocument doc = new PdfDocument();
        try {
            int pages = renderer.getPageCount();
            for (int i = 0; i < pages; i++) {
                PdfRenderer.Page page = renderer.openPage(i);
                int pw = page.getWidth(), ph = page.getHeight();
                int w = Math.max(1, (int) (pw * scale));
                int h = Math.max(1, (int) (ph * scale));
                Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                bmp.eraseColor(Color.WHITE);
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                page.close();
                byte[] jpg = ImageTools.toJpeg(bmp, quality);
                Bitmap small = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
                PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(pw, ph, i + 1).create();
                PdfDocument.Page outPage = doc.startPage(info);
                outPage.getCanvas().drawBitmap(small != null ? small : bmp, null,
                        new Rect(0, 0, pw, ph), new Paint(Paint.FILTER_BITMAP_FLAG));
                doc.finishPage(outPage);
                bmp.recycle();
                if (small != null) small.recycle();
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            doc.writeTo(bos);
            return bos.toByteArray();
        } finally {
            doc.close();
            renderer.close();
            fd.close();
        }
    }

    // ---------- PDF to images ----------
    static List<byte[]> pdfToImages(Context ctx, Uri uri, int qualityChoice) throws Exception {
        float scale = qualityChoice == 0 ? 1.5f : qualityChoice == 1 ? 2.0f : 3.0f;
        int quality = qualityChoice == 0 ? 80 : qualityChoice == 1 ? 88 : 95;
        ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(uri, "r");
        if (fd == null) throw new Exception("PDF khul nahi payi");
        PdfRenderer renderer;
        try {
            renderer = new PdfRenderer(fd);
        } catch (Exception e) {
            fd.close();
            throw new Exception("PDF khul nahi payi — password-protected ya corrupted ho sakti hai.");
        }
        List<byte[]> out = new ArrayList<>();
        try {
            for (int i = 0; i < renderer.getPageCount(); i++) {
                PdfRenderer.Page page = renderer.openPage(i);
                int w = Math.max(1, (int) (page.getWidth() * scale));
                int h = Math.max(1, (int) (page.getHeight() * scale));
                // Cap very large pages to stay memory-safe
                float cap = Math.min(1f, 3000f / Math.max(w, h));
                w = Math.max(1, (int) (w * cap));
                h = Math.max(1, (int) (h * cap));
                Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                bmp.eraseColor(Color.WHITE);
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                page.close();
                out.add(ImageTools.toJpeg(bmp, quality));
                bmp.recycle();
            }
        } finally {
            renderer.close();
            fd.close();
        }
        return out;
    }

    // ---------- preview thumbnails ----------
    static int rendererPageCount(Context ctx, Uri uri) throws Exception {
        ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(uri, "r");
        if (fd == null) throw new Exception("PDF khul nahi payi");
        try (PdfRenderer r = new PdfRenderer(fd)) {
            return r.getPageCount();
        } catch (Exception e) {
            throw new Exception("Preview nahi ban paya — PDF password-protected ya corrupted ho sakti hai.");
        } finally {
            fd.close();
        }
    }

    static Bitmap renderPage(Context ctx, Uri uri, int pageIndex, int widthPx) throws Exception {
        ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(uri, "r");
        if (fd == null) throw new Exception("PDF khul nahi payi");
        PdfRenderer renderer = null;
        try {
            renderer = new PdfRenderer(fd);
            PdfRenderer.Page page = renderer.openPage(pageIndex);
            float ratio = (float) page.getHeight() / Math.max(1, page.getWidth());
            int h = Math.max(1, (int) (widthPx * ratio));
            Bitmap bmp = Bitmap.createBitmap(widthPx, h, Bitmap.Config.ARGB_8888);
            bmp.eraseColor(Color.WHITE);
            page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            page.close();
            return bmp;
        } finally {
            if (renderer != null) renderer.close();
            fd.close();
        }
    }

    /** Render all page thumbnails (small). Blocking; background thread only. */
    static List<Bitmap> thumbnails(Context ctx, Uri uri, int widthPx, int maxPages) throws Exception {
        ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(uri, "r");
        if (fd == null) throw new Exception("PDF khul nahi payi");
        PdfRenderer renderer;
        try {
            renderer = new PdfRenderer(fd);
        } catch (Exception e) {
            fd.close();
            throw new Exception("Preview nahi ban paya — PDF password-protected ya corrupted ho sakti hai. "
                    + "Pehle 'Password Hatao' tool se unlock karo.");
        }
        List<Bitmap> out = new ArrayList<>();
        try {
            int n = Math.min(renderer.getPageCount(), maxPages);
            for (int i = 0; i < n; i++) {
                PdfRenderer.Page page = renderer.openPage(i);
                float ratio = (float) page.getHeight() / Math.max(1, page.getWidth());
                int h = Math.max(1, (int) (widthPx * ratio));
                Bitmap bmp = Bitmap.createBitmap(widthPx, h, Bitmap.Config.ARGB_8888);
                bmp.eraseColor(Color.WHITE);
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                page.close();
                out.add(bmp);
            }
        } finally {
            renderer.close();
            fd.close();
        }
        return out;
    }
}
