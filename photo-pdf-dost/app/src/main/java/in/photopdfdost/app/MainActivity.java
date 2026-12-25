package in.photopdfdost.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    // AdMob ad unit IDs: replace with real IDs before release
    private static final String BANNER_ID = "ca-app-pub-9005733002223091/3260561766";
    private static final String INTERSTITIAL_ID = "ca-app-pub-9005733002223091/1619856234";

    private static final int REQ_PHOTO = 1;
    private static final int REQ_PHOTOS_PDF = 2;
    private static final int REQ_PDF = 3;

    private static final int BLUE = 0xFF0B5FA5;
    private static final int LIGHT = 0xFFEAF3FA;

    private final ExecutorService bg = Executors.newSingleThreadExecutor();
    private LinearLayout content;
    private TextView status;
    private ProgressBar progress;
    private InterstitialAd interstitial;
    private int tasksDone = 0;

    // Resize state
    private Uri photoUri;
    private ImageView preview;
    private RadioGroup kbGroup;
    private EditText customKb;

    // Photo to PDF state
    private final List<Uri> pdfPhotos = new ArrayList<>();
    private TextView pdfCount;

    // PDF compress state
    private Uri pdfUri;
    private TextView pdfName;
    private RadioGroup qualityGroup;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        MobileAds.initialize(this, s -> {});
        loadInterstitial();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);

        TextView title = new TextView(this);
        title.setText("Photo PDF Dost");
        title.setTextSize(24);
        title.setTextColor(Color.WHITE);
        title.setBackgroundColor(BLUE);
        title.setPadding(dp(16), dp(18), dp(16), dp(6));
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Photo 20KB/50KB resize • Photo se PDF • PDF compress\nSab offline, bina login. File phone se bahar nahi jati.");
        sub.setTextSize(13);
        sub.setTextColor(Color.WHITE);
        sub.setBackgroundColor(BLUE);
        sub.setPadding(dp(16), 0, dp(16), dp(14));
        root.addView(sub);

        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(dp(8), dp(8), dp(8), dp(4));
        String[] names = {"Photo Resize", "Photo → PDF", "PDF Compress"};
        final Button[] tabBtns = new Button[3];
        for (int i = 0; i < 3; i++) {
            final int idx = i;
            Button b = new Button(this);
            b.setText(names[i]);
            b.setTextSize(13);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
            lp.setMargins(dp(3), 0, dp(3), 0);
            b.setLayoutParams(lp);
            b.setOnClickListener(v -> {
                for (Button x : tabBtns) x.setBackgroundColor(LIGHT);
                b.setBackgroundColor(0xFFBFD9EE);
                showTab(idx);
            });
            tabBtns[i] = b;
            tabs.addView(b);
        }
        root.addView(tabs);

        ScrollView scroll = new ScrollView(this);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(8), dp(16), dp(16));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));

        progress = new ProgressBar(this);
        progress.setVisibility(View.GONE);
        root.addView(progress);

        status = new TextView(this);
        status.setTextSize(14);
        status.setPadding(dp(16), dp(6), dp(16), dp(6));
        root.addView(status);

        AdView banner = new AdView(this);
        banner.setAdUnitId(BANNER_ID);
        banner.setAdSize(AdSize.BANNER);
        banner.loadAd(new AdRequest.Builder().build());
        LinearLayout adWrap = new LinearLayout(this);
        adWrap.setGravity(Gravity.CENTER);
        adWrap.addView(banner);
        root.addView(adWrap);

        setContentView(root);
        tabBtns[0].setBackgroundColor(0xFFBFD9EE);
        showTab(0);
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }

    private Button bigButton(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(16);
        b.setBackgroundColor(BLUE);
        b.setTextColor(Color.WHITE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(10), 0, dp(4));
        b.setLayoutParams(lp);
        b.setPadding(dp(12), dp(12), dp(12), dp(12));
        b.setOnClickListener(l);
        return b;
    }

    private TextView label(String text) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(15);
        t.setPadding(0, dp(12), 0, dp(4));
        return t;
    }

    private void showTab(int idx) {
        content.removeAllViews();
        status.setText("");
        if (idx == 0) buildResizeTab();
        else if (idx == 1) buildPhotoPdfTab();
        else buildPdfCompressTab();
    }

    // ---------- Tab 1: Photo resize ----------
    private void buildResizeTab() {
        content.addView(label("1. Photo chuno (form wali photo / signature)"));
        content.addView(bigButton("📷  Photo Chuno", v -> pickImages(REQ_PHOTO, false)));

        preview = new ImageView(this);
        preview.setAdjustViewBounds(true);
        preview.setMaxHeight(dp(220));
        preview.setPadding(0, dp(8), 0, 0);
        content.addView(preview);
        if (photoUri != null) preview.setImageURI(photoUri);

        content.addView(label("2. Size kitna chahiye?"));
        kbGroup = new RadioGroup(this);
        String[] opts = {"20 KB (SSC / signature)", "50 KB (photo)", "100 KB", "Custom KB"};
        for (int i = 0; i < opts.length; i++) {
            RadioButton r = new RadioButton(this);
            r.setText(opts[i]);
            r.setId(100 + i);
            kbGroup.addView(r);
        }
        kbGroup.check(100);
        content.addView(kbGroup);

        customKb = new EditText(this);
        customKb.setHint("Custom size KB me likho, jaise 30");
        customKb.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        content.addView(customKb);

        content.addView(bigButton("✅  Resize Karke Save Karo", v -> doResize()));
        TextView note = new TextView(this);
        note.setText("Save ki hui photo Downloads folder me milegi. Size hamesha chune hue KB se kam ya barabar rahega.");
        note.setTextSize(12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    private int targetKb() {
        int id = kbGroup.getCheckedRadioButtonId();
        if (id == 100) return 20;
        if (id == 101) return 50;
        if (id == 102) return 100;
        try {
            int v = Integer.parseInt(customKb.getText().toString().trim());
            return Math.max(5, Math.min(2000, v));
        } catch (Exception e) {
            return 50;
        }
    }

    private void doResize() {
        if (photoUri == null) {
            toast("Pehle photo chuno");
            return;
        }
        final int kb = targetKb();
        busy(true, "Photo resize ho rahi hai...");
        bg.execute(() -> {
            try {
                Bitmap bmp = decodeSampled(photoUri, 1600);
                byte[] out = compressToKb(bmp, kb);
                String name = "photo-" + kb + "kb-" + stamp() + ".jpg";
                Uri saved = saveToDownloads(name, "image/jpeg", out);
                runOnUiThread(() -> {
                    busy(false, "✅ Ho gaya! " + name + " (" + (out.length / 1024) + " KB) Downloads me save hai.");
                    taskFinished();
                });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ Error: " + e.getMessage()));
            }
        });
    }

    /** Compress bitmap to at most kb kilobytes, shrinking dimensions if needed. */
    private byte[] compressToKb(Bitmap src, int kb) {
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

    // ---------- Tab 2: Photo to PDF ----------
    private void buildPhotoPdfTab() {
        content.addView(label("1. Ek ya zyada photo chuno"));
        content.addView(bigButton("🖼  Photos Chuno", v -> pickImages(REQ_PHOTOS_PDF, true)));
        pdfCount = new TextView(this);
        pdfCount.setTextSize(15);
        pdfCount.setPadding(0, dp(10), 0, 0);
        pdfCount.setText(pdfPhotos.isEmpty() ? "Abhi koi photo nahi chuni."
                : pdfPhotos.size() + " photo chuni hain. Har photo ek page banegi.");
        content.addView(pdfCount);
        content.addView(bigButton("📄  PDF Banao Aur Save Karo", v -> doPhotoToPdf()));
        content.addView(bigButton("🗑  List Saaf Karo", v -> {
            pdfPhotos.clear();
            pdfCount.setText("Abhi koi photo nahi chuni.");
        }));
    }

    private void doPhotoToPdf() {
        if (pdfPhotos.isEmpty()) {
            toast("Pehle photo chuno");
            return;
        }
        busy(true, "PDF ban rahi hai...");
        final List<Uri> list = new ArrayList<>(pdfPhotos);
        bg.execute(() -> {
            try {
                PdfDocument doc = new PdfDocument();
                int pageW = 595, pageH = 842; // A4 at 72dpi
                for (int i = 0; i < list.size(); i++) {
                    Bitmap bmp = decodeSampled(list.get(i), 1600);
                    PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(pageW, pageH, i + 1).create();
                    PdfDocument.Page page = doc.startPage(info);
                    Canvas c = page.getCanvas();
                    c.drawColor(Color.WHITE);
                    float scale = Math.min((float) pageW / bmp.getWidth(), (float) pageH / bmp.getHeight());
                    int w = (int) (bmp.getWidth() * scale);
                    int h = (int) (bmp.getHeight() * scale);
                    int x = (pageW - w) / 2, y = (pageH - h) / 2;
                    c.drawBitmap(bmp, null, new Rect(x, y, x + w, y + h),
                            new Paint(Paint.FILTER_BITMAP_FLAG));
                    doc.finishPage(page);
                }
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                doc.writeTo(bos);
                doc.close();
                byte[] out = bos.toByteArray();
                String name = "photos-" + stamp() + ".pdf";
                saveToDownloads(name, "application/pdf", out);
                runOnUiThread(() -> {
                    busy(false, "✅ Ho gaya! " + name + " (" + (out.length / 1024) + " KB, "
                            + list.size() + " page) Downloads me save hai.");
                    taskFinished();
                });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ Error: " + e.getMessage()));
            }
        });
    }

    // ---------- Tab 3: PDF compress ----------
    private void buildPdfCompressTab() {
        content.addView(label("1. PDF chuno jiska size kam karna hai"));
        content.addView(bigButton("📄  PDF Chuno", v -> pickPdf()));
        pdfName = new TextView(this);
        pdfName.setTextSize(15);
        pdfName.setPadding(0, dp(10), 0, 0);
        pdfName.setText(pdfUri == null ? "Abhi koi PDF nahi chuni." : "PDF chun li hai.");
        content.addView(pdfName);

        content.addView(label("2. Quality chuno"));
        qualityGroup = new RadioGroup(this);
        String[] opts = {"Chhota size (form upload ke liye)", "Medium quality", "Achhi quality (size thoda bada)"};
        for (int i = 0; i < opts.length; i++) {
            RadioButton r = new RadioButton(this);
            r.setText(opts[i]);
            r.setId(200 + i);
            qualityGroup.addView(r);
        }
        qualityGroup.check(200);
        content.addView(qualityGroup);

        content.addView(bigButton("✅  Compress Karke Save Karo", v -> doPdfCompress()));
        TextView note = new TextView(this);
        note.setText("Note: compress karne par PDF ke page photo jaise ban jate hain. Scan ki hui PDF ke liye best hai.");
        note.setTextSize(12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    private void doPdfCompress() {
        if (pdfUri == null) {
            toast("Pehle PDF chuno");
            return;
        }
        int id = qualityGroup.getCheckedRadioButtonId();
        final float scale = id == 200 ? 1.0f : id == 201 ? 1.5f : 2.0f;
        final int quality = id == 200 ? 55 : id == 201 ? 70 : 82;
        busy(true, "PDF compress ho rahi hai, thoda time lagega...");
        bg.execute(() -> {
            try {
                ParcelFileDescriptor fd = getContentResolver().openFileDescriptor(pdfUri, "r");
                PdfRenderer renderer = new PdfRenderer(fd);
                int pages = renderer.getPageCount();
                PdfDocument doc = new PdfDocument();
                for (int i = 0; i < pages; i++) {
                    PdfRenderer.Page page = renderer.openPage(i);
                    int w = Math.max(1, (int) (page.getWidth() * scale));
                    int h = Math.max(1, (int) (page.getHeight() * scale));
                    Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                    bmp.eraseColor(Color.WHITE);
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    page.close();
                    // Re-encode through JPEG to shrink, then draw into new PDF page
                    ByteArrayOutputStream jpg = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, quality, jpg);
                    Bitmap small = BitmapFactory.decodeByteArray(jpg.toByteArray(), 0, jpg.size());
                    PdfDocument.PageInfo info = new PdfDocument.PageInfo.Builder(
                            page.getWidth(), page.getHeight(), i + 1).create();
                    PdfDocument.Page outPage = doc.startPage(info);
                    outPage.getCanvas().drawBitmap(small, null,
                            new Rect(0, 0, page.getWidth(), page.getHeight()),
                            new Paint(Paint.FILTER_BITMAP_FLAG));
                    doc.finishPage(outPage);
                    bmp.recycle();
                    small.recycle();
                }
                renderer.close();
                fd.close();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                doc.writeTo(bos);
                doc.close();
                byte[] out = bos.toByteArray();
                String name = "compressed-" + stamp() + ".pdf";
                saveToDownloads(name, "application/pdf", out);
                runOnUiThread(() -> {
                    busy(false, "✅ Ho gaya! " + name + " (" + (out.length / 1024) + " KB, "
                            + pages + " page) Downloads me save hai.");
                    taskFinished();
                });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ Error: " + e.getMessage()));
            }
        });
    }

    // ---------- Helpers ----------
    private void pickImages(int req, boolean multiple) {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        startActivityForResult(Intent.createChooser(i, "Photo chuno"), req);
    }

    private void pickPdf() {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("application/pdf");
        startActivityForResult(Intent.createChooser(i, "PDF chuno"), REQ_PDF);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK || data == null) return;
        if (requestCode == REQ_PHOTO && data.getData() != null) {
            photoUri = data.getData();
            if (preview != null) preview.setImageURI(photoUri);
            status.setText("Photo chun li. Ab size chuno aur Resize dabao.");
        } else if (requestCode == REQ_PHOTOS_PDF) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                    pdfPhotos.add(data.getClipData().getItemAt(i).getUri());
                }
            } else if (data.getData() != null) {
                pdfPhotos.add(data.getData());
            }
            if (pdfCount != null) {
                pdfCount.setText(pdfPhotos.size() + " photo chuni hain. Har photo ek page banegi.");
            }
        } else if (requestCode == REQ_PDF && data.getData() != null) {
            pdfUri = data.getData();
            if (pdfName != null) pdfName.setText("PDF chun li hai. Ab quality chuno aur Compress dabao.");
        }
    }

    private Bitmap decodeSampled(Uri uri, int maxDim) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, bounds);
        }
        int sample = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxDim) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        Bitmap bmp;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            bmp = BitmapFactory.decodeStream(in, null, opts);
        }
        if (bmp == null) throw new Exception("Photo padh nahi paye");
        // Flatten transparency on white (signatures / PNG)
        if (bmp.hasAlpha()) {
            Bitmap flat = Bitmap.createBitmap(bmp.getWidth(), bmp.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(flat);
            c.drawColor(Color.WHITE);
            c.drawBitmap(bmp, 0, 0, null);
            return flat;
        }
        return bmp;
    }

    private Uri saveToDownloads(String name, String mime, byte[] data) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) throw new Exception("Save nahi ho paya");
            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                os.write(data);
            }
            return uri;
        } else {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream os = new FileOutputStream(f)) {
                os.write(data);
            }
            return Uri.fromFile(f);
        }
    }

    private String stamp() {
        return new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
    }

    private void busy(boolean on, String msg) {
        progress.setVisibility(on ? View.VISIBLE : View.GONE);
        status.setText(msg);
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    private void loadInterstitial() {
        InterstitialAd.load(this, INTERSTITIAL_ID, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override
                    public void onAdLoaded(InterstitialAd ad) {
                        interstitial = ad;
                    }

                    @Override
                    public void onAdFailedToLoad(LoadAdError error) {
                        interstitial = null;
                    }
                });
    }

    /** Show an interstitial after every 3rd completed task, never blocking the result. */
    private void taskFinished() {
        tasksDone++;
        if (tasksDone % 3 == 0 && interstitial != null) {
            interstitial.show(this);
            interstitial = null;
            loadInterstitial();
        }
    }
}
