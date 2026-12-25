package in.photopdfdost.app;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.material.bottomnavigation.BottomNavigationView;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.chip.ChipGroup;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.progressindicator.LinearProgressIndicator;
import com.google.android.material.slider.Slider;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.File;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Photo PDF Dost 2.0 — Material 3, single activity, programmatic UI.
 * Home dashboard + Tools grid + Files (recents) + Settings via bottom nav.
 * Every tool runs fully on-device; files save to Downloads.
 */
public class MainActivity extends AppCompatActivity {

    private static final String BANNER_ID = "ca-app-pub-9005733002223091/3260561766";
    private static final String INTERSTITIAL_ID = "ca-app-pub-9005733002223091/1619856234";

    // Picker request codes
    private static final int REQ_RESIZE_PHOTO = 101;
    private static final int REQ_EDIT_PHOTO = 102;
    private static final int REQ_PHOTOS_PDF = 103;
    private static final int REQ_OCR_PHOTO = 104;
    private static final int REQ_COMPRESS_PDF = 105;
    private static final int REQ_MERGE_PDFS = 106;
    private static final int REQ_SPLIT_PDF = 107;
    private static final int REQ_PAGES_PDF = 108;
    private static final int REQ_PDFIMG_PDF = 109;
    private static final int REQ_PROTECT_PDF = 110;
    private static final int REQ_UNLOCK_PDF = 111;
    private static final int REQ_PREVIEW_PDF = 112;
    private static final int REQ_CAMERA = 113;
    private static final int REQ_MLKIT_SCAN = 114;

    private final ExecutorService bg = Executors.newSingleThreadExecutor();

    private LinearLayout content;
    private ScrollView scroll;
    private TextView status;
    private LinearProgressIndicator progress;
    private BottomNavigationView bottomNav;
    private LinearLayout adWrap;
    private AdView banner;
    private InterstitialAd interstitial;
    private ConsentInformation consentInfo;
    private boolean adsInitialized = false;
    private int tasksDone = 0;

    private String section = "home";      // home | tools | files | settings
    private String openTool = null;       // tool id when a tool screen is open
    private boolean onboarding = false;
    private int onboardingPage = 0;
    private String filesQuery = "";

    // ---- per-tool state (survives screen rebuilds after picking) ----
    private Uri resizeUri;
    private int resizeKbChoice = 0;
    private int resizeRotation = 0;

    private Uri editUri;
    private Bitmap editBase;
    private int editAspect = 0;           // 0 full 1 square 2 4:3 3 16:9 4 3:4
    private int editRotation = 0;
    private int editBrightness = 0;
    private int editContrast = 0;
    private int editKbChoice = 0;         // 0 original 1 20KB 2 50KB 3 100KB
    private int editPreviewSeq = 0;

    private final List<Uri> pdfPhotos = new ArrayList<>();
    private int ppPageSize = 0, ppOrient = 0, ppMargin = 1, ppQuality = 1;

    private final List<Uri> scanPages = new ArrayList<>();
    private final List<Integer> scanRotations = new ArrayList<>();
    private Uri cameraOutUri;

    private Uri ocrUri;
    private int ocrScript = 0;            // 0 English/Latin 1 Hindi/Devanagari
    private String ocrText = "";

    private Uri compressUri;
    private int compressQuality = 0;

    private final List<Uri> mergeUris = new ArrayList<>();

    private Uri splitUri;
    private int splitPages = -1;

    private Uri pagesUri;
    private List<PdfTools.PageOp> pageOps = new ArrayList<>();
    private List<Bitmap> pageThumbs = new ArrayList<>();
    private boolean pagesLoading = false;

    private Uri pdfImgUri;
    private int pdfImgQuality = 1;

    private Uri protectUri;
    private Uri unlockUri;

    private Uri previewUri;
    private List<Bitmap> previewThumbs = new ArrayList<>();
    private boolean previewLoading = false;

    private static class Tool {
        final String id, emoji, title, sub, category;
        Tool(String id, String emoji, String title, String sub, String category) {
            this.id = id; this.emoji = emoji; this.title = title; this.sub = sub;
            this.category = category;
        }
    }

    private static final Tool[] TOOLS = {
            new Tool("resize", "📷", "Photo Resize", "20KB / 50KB / 100KB form photo", "Photo Tools"),
            new Tool("edit", "🎨", "Photo Edit", "Crop, rotate, brightness", "Photo Tools"),
            new Tool("photopdf", "🖼️", "Photo → PDF", "Photos se ek PDF banao", "Photo Tools"),
            new Tool("scan", "📠", "Document Scan", "Camera se scan karke PDF", "Scan & Text"),
            new Tool("ocr", "🔤", "Photo se Text", "OCR — photo ka text nikalo", "Scan & Text"),
            new Tool("compress", "🗜️", "PDF Compress", "PDF ka size kam karo", "PDF Tools"),
            new Tool("merge", "🔗", "PDF Merge", "Kai PDF ko ek banao", "PDF Tools"),
            new Tool("split", "✂️", "PDF Split", "Page range alag karo", "PDF Tools"),
            new Tool("pages", "📑", "PDF Pages", "Rotate / delete / order badlo", "PDF Tools"),
            new Tool("pdfimg", "🌄", "PDF → Photo", "Har page JPG banao", "PDF Tools"),
            new Tool("protect", "🔒", "Password Lagao", "PDF ko password se band karo", "PDF Tools"),
            new Tool("unlock", "🔓", "Password Hatao", "Apni PDF ka password hatao", "PDF Tools"),
            new Tool("preview", "👀", "PDF Preview", "PDF ke page dekho", "PDF Tools"),
    };

    private Tool toolById(String id) {
        for (Tool t : TOOLS) if (t.id.equals(id)) return t;
        return TOOLS[0];
    }

    // ================= lifecycle =================
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        applySavedTheme();
        super.onCreate(savedInstanceState);
        PdfTools.init(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(12), dp(16), dp(20));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        progress = new LinearProgressIndicator(this);
        progress.setIndeterminate(true);
        progress.setVisibility(View.GONE);
        root.addView(progress);

        status = Ui.muted(this, "", 14);
        status.setPadding(dp(16), dp(4), dp(16), dp(4));
        root.addView(status);

        adWrap = new LinearLayout(this);
        adWrap.setGravity(Gravity.CENTER);
        root.addView(adWrap);

        bottomNav = new BottomNavigationView(this);
        bottomNav.inflateMenu(R.menu.bottom_nav);
        bottomNav.setOnItemSelectedListener(item -> {
            int id = item.getItemId();
            if (id == R.id.nav_home) showSection("home");
            else if (id == R.id.nav_tools) showSection("tools");
            else if (id == R.id.nav_files) showSection("files");
            else if (id == R.id.nav_settings) showSection("settings");
            return true;
        });
        root.addView(bottomNav);

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            content.setPadding(dp(16), dp(12) + bars.top, dp(16), dp(20));
            bottomNav.setPadding(0, 0, 0, bars.bottom);
            return insets;
        });

        setContentView(root);

        boolean firstLaunch = !FileStore.prefs(this).getBoolean("onboarding_done", false);
        if (firstLaunch) {
            onboarding = true;
            onboardingPage = 0;
            showOnboarding();
        } else {
            showSection("home");
        }
        startConsentAndAds();
    }

    @Override
    protected void onDestroy() {
        if (banner != null) banner.destroy();
        bg.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (onboarding) {
            finishOnboarding();
        } else if (openTool != null) {
            showSection("tools");
            bottomNav.setSelectedItemId(R.id.nav_tools);
        } else if (!"home".equals(section)) {
            showSection("home");
            bottomNav.setSelectedItemId(R.id.nav_home);
        } else {
            super.onBackPressed();
        }
    }

    private void applySavedTheme() {
        int mode = FileStore.prefs(this).getInt("theme_mode", 0);
        AppCompatDelegate.setDefaultNightMode(mode == 1
                ? AppCompatDelegate.MODE_NIGHT_NO
                : mode == 2 ? AppCompatDelegate.MODE_NIGHT_YES
                : AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);
    }

    private int dp(int v) { return Ui.dp(this, v); }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    private void busy(boolean on, String msg) {
        progress.setVisibility(on ? View.VISIBLE : View.GONE);
        if (msg != null) status.setText(msg);
    }

    // ================= ads + consent =================
    private void startConsentAndAds() {
        consentInfo = UserMessagingPlatform.getConsentInformation(this);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
        consentInfo.requestConsentInfoUpdate(this, params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this,
                        formError -> {
                            if (consentInfo.canRequestAds()) initializeAds();
                        }),
                requestError -> {
                    if (consentInfo.canRequestAds()) initializeAds();
                });
        // Returning users who already consented: don't wait for the form flow.
        if (consentInfo.canRequestAds()) initializeAds();
    }

    private void initializeAds() {
        if (adsInitialized) return;
        adsInitialized = true;
        MobileAds.initialize(this, initStatus -> {});
        // Anchored adaptive banner sized to the screen width
        int widthDp = getResources().getDisplayMetrics().widthPixels
                / Math.max(1, (int) getResources().getDisplayMetrics().density);
        banner = new AdView(this);
        banner.setAdUnitId(BANNER_ID);
        banner.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(this, widthDp));
        banner.setContentDescription("Advertisement");
        adWrap.removeAllViews();
        adWrap.addView(banner);
        banner.loadAd(new AdRequest.Builder().build());
        loadInterstitial();
    }

    private void loadInterstitial() {
        InterstitialAd.load(this, INTERSTITIAL_ID, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(InterstitialAd ad) { interstitial = ad; }
                    @Override public void onAdFailedToLoad(LoadAdError error) { interstitial = null; }
                });
    }

    /** Interstitial only after a task fully completes, every 3rd task. */
    private void maybeShowInterstitial() {
        tasksDone++;
        if (tasksDone % 3 == 0 && interstitial != null) {
            interstitial.show(this);
            interstitial = null;
            loadInterstitial();
        }
    }

    // ================= background task runner =================
    private static class Result {
        Uri uri; String name; String mime; String detail;
        Result(Uri uri, String name, String mime, String detail) {
            this.uri = uri; this.name = name; this.mime = mime; this.detail = detail;
        }
    }

    private interface BgTask { Result run() throws Exception; }

    private void runTask(String busyMsg, BgTask task) {
        busy(true, busyMsg);
        bg.execute(() -> {
            try {
                Result r = task.run();
                runOnUiThread(() -> {
                    busy(false, "✅ Ho gaya! " + r.name + " Downloads me save hai.");
                    showResultDialog(r);
                });
            } catch (Exception e) {
                String msg = e.getMessage() == null ? "Kuch galat ho gaya" : e.getMessage();
                runOnUiThread(() -> busy(false, "❌ " + msg));
            }
        });
    }

    private void showResultDialog(Result r) {
        MaterialAlertDialogBuilder b = new MaterialAlertDialogBuilder(this)
                .setTitle("✅ Ho gaya!")
                .setMessage(r.name + "\n" + (r.detail == null ? "" : r.detail + "\n")
                        + "Downloads folder me save hai.")
                .setPositiveButton("OK", null)
                .setNeutralButton("Share", (d, w) -> FileStore.share(this, r.uri, r.mime))
                .setNegativeButton("Kholo", (d, w) -> {
                    try { FileStore.open(this, r.uri, r.mime); }
                    catch (Exception e) { toast("Kholne wala app nahi mila"); }
                });
        androidx.appcompat.app.AlertDialog dialog = b.create();
        dialog.setOnDismissListener(d -> maybeShowInterstitial());
        dialog.show();
    }

    // ================= navigation =================
    private void showSection(String s) {
        section = s;
        openTool = null;
        onboarding = false;
        bottomNav.setVisibility(View.VISIBLE);
        adWrap.setVisibility(View.VISIBLE);
        status.setText("");
        content.removeAllViews();
        scroll.scrollTo(0, 0);
        switch (s) {
            case "tools": buildTools(); break;
            case "files": buildFiles(); break;
            case "settings": buildSettings(); break;
            default: buildHome(); break;
        }
    }

    private void showTool(String id) {
        openTool = id;
        onboarding = false;
        status.setText("");
        content.removeAllViews();
        scroll.scrollTo(0, 0);
        Tool t = toolById(id);
        LinearLayout header = Ui.row(this);
        MaterialButton back = Ui.small(this, "← Wapas", v -> {
            showSection("tools");
            bottomNav.setSelectedItemId(R.id.nav_tools);
        });
        header.addView(back);
        TextView title = Ui.text(this, t.emoji + "  " + t.title, 20, true);
        title.setPadding(dp(8), 0, 0, 0);
        header.addView(title);
        content.addView(header);
        TextView sub = Ui.muted(this, t.sub + " • Sab offline, file phone se bahar nahi jati.", 13);
        sub.setPadding(0, dp(4), 0, dp(8));
        content.addView(sub);

        switch (id) {
            case "resize": buildResize(); break;
            case "edit": buildEdit(); break;
            case "photopdf": buildPhotoPdf(); break;
            case "scan": buildScan(); break;
            case "ocr": buildOcr(); break;
            case "compress": buildCompress(); break;
            case "merge": buildMerge(); break;
            case "split": buildSplit(); break;
            case "pages": buildPages(); break;
            case "pdfimg": buildPdfImg(); break;
            case "protect": buildPassword(true); break;
            case "unlock": buildPassword(false); break;
            case "preview": buildPreview(); break;
            default: buildHome(); break;
        }
    }

    private void rebuildTool() {
        if (openTool != null) showTool(openTool);
    }

    // ================= onboarding =================
    private void showOnboarding() {
        bottomNav.setVisibility(View.GONE);
        adWrap.setVisibility(View.GONE);
        content.removeAllViews();
        String[][] pages = {
                {"📷", "Form wali photo, exact KB me",
                        "20KB / 50KB / 100KB — SSC, bank, railway form ke liye photo aur signature ek tap me ready."},
                {"📄", "Saare PDF kaam ek jagah",
                        "Photo se PDF, merge, split, compress, password, page rotate/delete — bina internet, bina login."},
                {"🔒", "100% private, sab offline",
                        "File phone se bahar nahi jati. Scan aur OCR bhi phone par hi hota hai. Save file Downloads me milti hai."},
        };
        String[] p = pages[onboardingPage];
        TextView emoji = Ui.text(this, p[0], 64, false);
        emoji.setGravity(Gravity.CENTER);
        emoji.setPadding(0, dp(60), 0, dp(16));
        content.addView(emoji);
        TextView title = Ui.text(this, p[1], 24, true);
        title.setGravity(Gravity.CENTER);
        content.addView(title);
        TextView body = Ui.muted(this, p[2], 16);
        body.setGravity(Gravity.CENTER);
        body.setPadding(dp(12), dp(12), dp(12), dp(24));
        content.addView(body);
        TextView dots = Ui.muted(this, onboardingPage == 0 ? "● ○ ○"
                : onboardingPage == 1 ? "○ ● ○" : "○ ○ ●", 16);
        dots.setGravity(Gravity.CENTER);
        content.addView(dots);
        boolean last = onboardingPage == pages.length - 1;
        content.addView(Ui.primary(this, last ? "Shuru Karo 🚀" : "Aage →", v -> {
            if (last) finishOnboarding();
            else { onboardingPage++; showOnboarding(); }
        }));
        if (!last) {
            content.addView(Ui.tonal(this, "Skip karo", v -> finishOnboarding()));
        }
    }

    private void finishOnboarding() {
        FileStore.prefs(this).edit().putBoolean("onboarding_done", true).apply();
        onboarding = false;
        showSection("home");
        bottomNav.setSelectedItemId(R.id.nav_home);
    }

    // ================= home / tools =================
    private void buildHome() {
        TextView hello = Ui.text(this, "Namaste! 🙏", 26, true);
        content.addView(hello);
        TextView tag = Ui.muted(this, getString(R.string.tagline), 14);
        tag.setPadding(0, dp(4), 0, dp(10));
        content.addView(tag);

        MaterialCardView hero = Ui.card(this);
        LinearLayout heroCol = Ui.column(this, 18);
        heroCol.addView(Ui.text(this, "⚡ Sabse zyada use hone wale", 17, true));
        heroCol.addView(Ui.muted(this,
                "Form bhar rahe ho? Photo 20KB/50KB karo, ya documents scan karke PDF banao.", 14));
        LinearLayout heroRow = Ui.row(this);
        MaterialButton b1 = Ui.small(this, "📷 Photo Resize", v -> showTool("resize"));
        MaterialButton b2 = Ui.small(this, "📠 Scan Karo", v -> showTool("scan"));
        heroRow.addView(b1);
        heroRow.addView(b2);
        heroCol.addView(heroRow);
        hero.addView(heroCol);
        content.addView(hero);

        content.addView(Ui.label(this, "Saare Tools"));
        addToolGrid(TOOLS);

        List<FileStore.Recent> recents = FileStore.recents(this);
        content.addView(Ui.label(this, "Haal ki Files"));
        if (recents.isEmpty()) {
            content.addView(Ui.emptyState(this, "🗂️", "Abhi koi file nahi bani",
                    "Upar se koi tool chuno — bani hui file yahan aur Files tab me dikhegi."));
        } else {
            int n = Math.min(3, recents.size());
            for (int i = 0; i < n; i++) content.addView(recentCard(recents.get(i), false));
            content.addView(Ui.tonal(this, "Saari files dekho →", v -> {
                showSection("files");
                bottomNav.setSelectedItemId(R.id.nav_files);
            }));
        }
    }

    private void buildTools() {
        content.addView(Ui.text(this, "Tools 🧰", 24, true));
        String currentCat = null;
        List<Tool> group = new ArrayList<>();
        for (Tool t : TOOLS) {
            if (currentCat != null && !currentCat.equals(t.category)) {
                content.addView(Ui.label(this, currentCat));
                addToolGrid(group.toArray(new Tool[0]));
                group = new ArrayList<>();
            }
            currentCat = t.category;
            group.add(t);
        }
        if (!group.isEmpty()) {
            content.addView(Ui.label(this, currentCat));
            addToolGrid(group.toArray(new Tool[0]));
        }
    }

    private void addToolGrid(Tool[] tools) {
        for (int i = 0; i < tools.length; i += 2) {
            LinearLayout row = Ui.row(this);
            row.setGravity(Gravity.TOP);
            row.addView(toolCard(tools[i]));
            if (i + 1 < tools.length) row.addView(toolCard(tools[i + 1]));
            else {
                View spacer = new View(this);
                spacer.setLayoutParams(new LinearLayout.LayoutParams(0, 1, 1));
                row.addView(spacer);
            }
            content.addView(row);
        }
    }

    private MaterialCardView toolCard(Tool t) {
        MaterialCardView card = Ui.card(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.setMargins(dp(4), dp(4), dp(4), dp(4));
        card.setLayoutParams(lp);
        card.setClickable(true);
        card.setFocusable(true);
        card.setContentDescription(t.title + ". " + t.sub);
        LinearLayout col = Ui.column(this, 14);
        col.setMinimumHeight(dp(118));
        col.addView(Ui.text(this, t.emoji, 30, false));
        TextView title = Ui.text(this, t.title, 16, true);
        title.setPadding(0, dp(8), 0, dp(2));
        col.addView(title);
        col.addView(Ui.muted(this, t.sub, 12));
        card.addView(col);
        card.setOnClickListener(v -> showTool(t.id));
        return card;
    }

    // ================= files =================
    private void buildFiles() {
        content.addView(Ui.text(this, "Meri Files 🗂️", 24, true));
        content.addView(Ui.muted(this,
                "App se bani files (Downloads me save hain). Search, share, rename, delete yahin se.", 13));
        Ui.Field search = Ui.field(this, "File search karo…", InputType.TYPE_CLASS_TEXT);
        search.edit.setText(filesQuery);
        search.edit.setSelection(filesQuery.length());
        search.edit.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(android.text.Editable s) {
                String q = s.toString();
                if (!q.equals(filesQuery)) {
                    filesQuery = q;
                    // Rebuild list only (keep keyboard/focus in the search box)
                    refreshFilesList();
                }
            }
        });
        content.addView(search.layout);
        LinearLayout listWrap = new LinearLayout(this);
        listWrap.setOrientation(LinearLayout.VERTICAL);
        listWrap.setTag("files_list");
        content.addView(listWrap);
        refreshFilesList();
    }

    private void refreshFilesList() {
        View found = content.findViewWithTag("files_list");
        if (!(found instanceof LinearLayout)) return;
        LinearLayout listWrap = (LinearLayout) found;
        listWrap.removeAllViews();
        List<FileStore.Recent> all = FileStore.recents(this);
        String q = filesQuery.trim().toLowerCase(Locale.ROOT);
        int shown = 0;
        for (FileStore.Recent r : all) {
            if (!q.isEmpty() && !r.name.toLowerCase(Locale.ROOT).contains(q)) continue;
            listWrap.addView(recentCard(r, true));
            shown++;
        }
        if (shown == 0) {
            listWrap.addView(all.isEmpty()
                    ? Ui.emptyState(this, "🗂️", "Abhi koi file nahi bani",
                            "Koi tool use karo — bani file yahan dikhegi aur Downloads me milegi.")
                    : Ui.emptyState(this, "🔍", "Kuch nahi mila",
                            "\"" + filesQuery + "\" se koi file match nahi hui."));
        }
    }

    private MaterialCardView recentCard(FileStore.Recent r, boolean fullActions) {
        MaterialCardView card = Ui.card(this);
        LinearLayout col = Ui.column(this, 14);
        String icon = r.mime != null && r.mime.contains("pdf") ? "📄"
                : r.mime != null && r.mime.startsWith("image") ? "🖼️" : "📁";
        TextView name = Ui.text(this, icon + "  " + r.name, 15, true);
        col.addView(name);
        String date = new SimpleDateFormat("d MMM, h:mm a", Locale.getDefault())
                .format(new Date(r.time));
        long size = FileStore.sizeOf(this, Uri.parse(r.uri));
        col.addView(Ui.muted(this, date + (size > 0 ? " • " + FileStore.humanSize(size) : "")
                + " • Downloads", 12));
        LinearLayout actions = Ui.row(this);
        actions.addView(Ui.small(this, "Kholo", v -> {
            try { FileStore.open(this, Uri.parse(r.uri), r.mime); }
            catch (Exception e) { toast("Kholne wala app nahi mila"); }
        }));
        actions.addView(Ui.small(this, "Share", v ->
                FileStore.share(this, Uri.parse(r.uri), r.mime)));
        if (r.mime != null && r.mime.contains("pdf")) {
            actions.addView(Ui.small(this, "Preview", v -> {
                previewUri = Uri.parse(r.uri);
                previewThumbs = new ArrayList<>();
                showTool("preview");
                loadPreviewThumbs();
            }));
        }
        if (fullActions) {
            actions.addView(Ui.small(this, "Rename", v -> renameDialog(r)));
            actions.addView(Ui.small(this, "Delete", v -> deleteDialog(r)));
        }
        col.addView(actions);
        card.addView(col);
        return card;
    }

    private void renameDialog(FileStore.Recent r) {
        Ui.Field f = Ui.field(this, "Naya naam", InputType.TYPE_CLASS_TEXT);
        f.edit.setText(r.name);
        new MaterialAlertDialogBuilder(this)
                .setTitle("Rename karo")
                .setView(f.layout)
                .setPositiveButton("Save", (d, w) -> {
                    String newName = f.value();
                    if (newName.isEmpty()) { toast("Naam khali nahi ho sakta"); return; }
                    int dot = r.name.lastIndexOf('.');
                    if (dot > 0 && !newName.contains(".")) newName += r.name.substring(dot);
                    if (FileStore.rename(this, r, newName)) {
                        toast("Naam badal gaya: " + newName);
                    } else {
                        toast("Rename nahi ho paya");
                    }
                    if ("files".equals(section) && openTool == null) refreshFilesList();
                    else showSection(section);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void deleteDialog(FileStore.Recent r) {
        new MaterialAlertDialogBuilder(this)
                .setTitle("Delete karo?")
                .setMessage(r.name + "\nYe file Downloads se bhi delete ho jayegi.")
                .setPositiveButton("Delete", (d, w) -> {
                    FileStore.delete(this, r);
                    toast("Delete ho gayi");
                    if ("files".equals(section) && openTool == null) refreshFilesList();
                    else showSection(section);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    // ================= settings =================
    private void buildSettings() {
        content.addView(Ui.text(this, "Settings ⚙️", 24, true));

        content.addView(Ui.label(this, "Theme"));
        int mode = FileStore.prefs(this).getInt("theme_mode", 0);
        ChipGroup themeChips = Ui.choiceChips(this,
                new String[]{"System", "Light ☀️", "Dark 🌙"}, mode);
        themeChips.setOnCheckedStateChangeListener((group, checkedIds) -> {
            int sel = Ui.checkedTag(group, 0);
            if (sel != FileStore.prefs(this).getInt("theme_mode", 0)) {
                FileStore.prefs(this).edit().putInt("theme_mode", sel).apply();
                applySavedTheme(); // AppCompat recreates the activity
            }
        });
        content.addView(themeChips);

        content.addView(Ui.label(this, "Privacy"));
        MaterialCardView privacy = Ui.card(this);
        LinearLayout pcol = Ui.column(this, 16);
        pcol.addView(Ui.text(this, "Sab kaam phone par hota hai", 15, true));
        pcol.addView(Ui.muted(this,
                "Photo, PDF, scan aur OCR — koi file upload nahi hoti, koi login nahi. "
                        + "Sirf ads (Google AdMob) ke liye internet use hota hai.", 13));
        privacy.addView(pcol);
        content.addView(privacy);
        if (consentInfo != null && consentInfo.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) {
            content.addView(Ui.tonal(this, "Ad privacy choices badlo", v ->
                    UserMessagingPlatform.showPrivacyOptionsForm(this, formError -> {
                        if (formError != null) toast("Privacy form nahi khula, baad me try karo");
                    })));
        }

        content.addView(Ui.label(this, "Files"));
        content.addView(Ui.tonal(this, "Recent list saaf karo (files delete nahi hongi)", v -> {
            FileStore.clearRecents(this);
            toast("Recent list saaf ho gayi. Asli files Downloads me hain.");
        }));

        content.addView(Ui.label(this, "App"));
        content.addView(Ui.tonal(this, "App tour dobara dekho", v -> {
            onboarding = true;
            onboardingPage = 0;
            openTool = null;
            showOnboarding();
        }));
        MaterialCardView about = Ui.card(this);
        LinearLayout acol = Ui.column(this, 16);
        acol.addView(Ui.text(this, "Photo PDF Dost 2.0", 15, true));
        acol.addView(Ui.muted(this,
                "StaxTech ka banaya hua free tool. Form photo resize, PDF tools, "
                        + "document scan aur OCR — sab offline.\nSupport: info@staxtech.in", 13));
        about.addView(acol);
        content.addView(about);
    }

    // ================= pickers =================
    private void pickImages(int req, boolean multiple) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("image/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        startActivityForResult(i, req);
    }

    private void pickPdfs(int req, boolean multiple) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("application/pdf");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        startActivityForResult(i, req);
    }

    private List<Uri> pickedUris(Intent data) {
        List<Uri> out = new ArrayList<>();
        if (data == null) return out;
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) out.add(clip.getItemAt(i).getUri());
        } else if (data.getData() != null) {
            out.add(data.getData());
        }
        for (Uri u : out) {
            try {
                getContentResolver().takePersistableUriPermission(u,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) {}
        }
        return out;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (resultCode != RESULT_OK) {
            if (requestCode == REQ_MLKIT_SCAN) status.setText("Scan cancel ho gaya.");
            return;
        }
        List<Uri> picked = pickedUris(data);
        switch (requestCode) {
            case REQ_RESIZE_PHOTO:
                if (!picked.isEmpty()) { resizeUri = picked.get(0); resizeRotation = 0; }
                rebuildTool();
                break;
            case REQ_EDIT_PHOTO:
                if (!picked.isEmpty()) {
                    editUri = picked.get(0);
                    editBase = null;
                    editRotation = 0; editBrightness = 0; editContrast = 0; editAspect = 0;
                }
                rebuildTool();
                break;
            case REQ_PHOTOS_PDF:
                pdfPhotos.addAll(picked);
                rebuildTool();
                break;
            case REQ_OCR_PHOTO:
                if (!picked.isEmpty()) { ocrUri = picked.get(0); ocrText = ""; }
                rebuildTool();
                break;
            case REQ_COMPRESS_PDF:
                if (!picked.isEmpty()) compressUri = picked.get(0);
                rebuildTool();
                break;
            case REQ_MERGE_PDFS:
                mergeUris.addAll(picked);
                rebuildTool();
                break;
            case REQ_SPLIT_PDF:
                if (!picked.isEmpty()) { splitUri = picked.get(0); splitPages = -1; }
                rebuildTool();
                loadSplitPageCount();
                break;
            case REQ_PAGES_PDF:
                if (!picked.isEmpty()) {
                    pagesUri = picked.get(0);
                    pageOps = new ArrayList<>();
                    pageThumbs = new ArrayList<>();
                }
                rebuildTool();
                loadPageThumbs();
                break;
            case REQ_PDFIMG_PDF:
                if (!picked.isEmpty()) pdfImgUri = picked.get(0);
                rebuildTool();
                break;
            case REQ_PROTECT_PDF:
                if (!picked.isEmpty()) protectUri = picked.get(0);
                rebuildTool();
                break;
            case REQ_UNLOCK_PDF:
                if (!picked.isEmpty()) unlockUri = picked.get(0);
                rebuildTool();
                break;
            case REQ_PREVIEW_PDF:
                if (!picked.isEmpty()) {
                    previewUri = picked.get(0);
                    previewThumbs = new ArrayList<>();
                }
                rebuildTool();
                loadPreviewThumbs();
                break;
            case REQ_CAMERA:
                if (cameraOutUri != null) {
                    scanPages.add(cameraOutUri);
                    scanRotations.add(0);
                    cameraOutUri = null;
                    status.setText("Page add ho gaya. Aur page lo ya PDF banao.");
                }
                rebuildTool();
                break;
            case REQ_MLKIT_SCAN:
                handleMlKitScanResult(data);
                break;
            default:
                break;
        }
    }

    private ImageView previewImage(Uri uri, int heightDp) {
        ImageView iv = new ImageView(this);
        iv.setAdjustViewBounds(true);
        iv.setMaxHeight(dp(heightDp));
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        iv.setPadding(0, dp(8), 0, dp(8));
        iv.setContentDescription("Chuni hui photo ka preview");
        if (uri != null) iv.setImageURI(uri);
        return iv;
    }

    private TextView pickedName(Uri uri, String emptyText) {
        TextView t = Ui.muted(this, uri == null ? emptyText
                : "✅ " + FileStore.displayName(this, uri), 14);
        t.setPadding(0, dp(8), 0, 0);
        return t;
    }

    // ================= tool: photo resize =================
    private void buildResize() {
        content.addView(Ui.label(this, "1. Photo chuno (form wali photo / signature)"));
        content.addView(Ui.tonal(this, "📷  Photo Chuno", v -> pickImages(REQ_RESIZE_PHOTO, false)));
        if (resizeUri != null) {
            content.addView(previewImage(resizeUri, 220));
            content.addView(Ui.tonal(this, "↻  Photo Ghumao (Rotate)", v -> {
                resizeRotation = (resizeRotation + 90) % 360;
                toast("Save karte time photo " + resizeRotation + "° ghum jayegi");
            }));
        }
        content.addView(Ui.label(this, "2. Size kitna chahiye?"));
        ChipGroup kbChips = Ui.choiceChips(this,
                new String[]{"20 KB (SSC/signature)", "50 KB (photo)", "100 KB", "Custom KB"},
                resizeKbChoice);
        content.addView(kbChips);
        Ui.Field custom = Ui.field(this, "Custom size KB me, jaise 30",
                InputType.TYPE_CLASS_NUMBER);
        content.addView(custom.layout);
        content.addView(Ui.primary(this, "✅  Resize Karke Save Karo", v -> {
            if (resizeUri == null) { toast("Pehle photo chuno"); return; }
            resizeKbChoice = Ui.checkedTag(kbChips, 0);
            int kb;
            if (resizeKbChoice == 0) kb = 20;
            else if (resizeKbChoice == 1) kb = 50;
            else if (resizeKbChoice == 2) kb = 100;
            else {
                try { kb = Math.max(5, Math.min(2000, Integer.parseInt(custom.value()))); }
                catch (Exception e) { toast("Custom KB sahi likho, jaise 30"); return; }
            }
            final int targetKb = kb;
            final Uri uri = resizeUri;
            final int rot = resizeRotation;
            runTask("Photo resize ho rahi hai...", () -> {
                Bitmap bmp = ImageTools.decodeSampled(this, uri, 1600);
                bmp = ImageTools.rotate(bmp, rot);
                byte[] out = ImageTools.compressToKb(bmp, targetKb);
                String name = "photo-" + targetKb + "kb-" + FileStore.stamp() + ".jpg";
                Uri saved = FileStore.save(this, name, "image/jpeg", out);
                return new Result(saved, name, "image/jpeg",
                        "Size: " + (out.length / 1024) + " KB (limit " + targetKb + " KB)");
            });
        }));
        TextView note = Ui.muted(this,
                "Save ki hui photo Downloads folder me milegi. Size hamesha chune hue KB se kam ya barabar rahega.", 12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    // ================= tool: photo edit =================
    private void buildEdit() {
        content.addView(Ui.label(this, "1. Photo chuno"));
        content.addView(Ui.tonal(this, "🎨  Photo Chuno", v -> pickImages(REQ_EDIT_PHOTO, false)));
        if (editUri == null) {
            content.addView(Ui.emptyState(this, "🎨", "Photo chuno, phir edit karo",
                    "Crop, rotate aur brightness/contrast — sab yahin, offline."));
            return;
        }
        ImageView preview = new ImageView(this);
        preview.setAdjustViewBounds(true);
        preview.setMaxHeight(dp(300));
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
        preview.setContentDescription("Edit preview");
        preview.setTag("edit_preview");
        content.addView(preview);
        if (editBase == null) {
            busy(true, "Photo load ho rahi hai...");
            final Uri uri = editUri;
            bg.execute(() -> {
                try {
                    Bitmap bmp = ImageTools.decodeSampled(this, uri, 1400);
                    runOnUiThread(() -> {
                        editBase = bmp;
                        busy(false, "");
                        refreshEditPreview();
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> busy(false, "❌ " + e.getMessage()));
                }
            });
        } else {
            refreshEditPreview();
        }

        content.addView(Ui.label(this, "2. Crop (shape chuno)"));
        ChipGroup aspect = Ui.choiceChips(this,
                new String[]{"Full photo", "Square 1:1", "4:3", "16:9", "3:4 (passport)"}, editAspect);
        aspect.setOnCheckedStateChangeListener((g, ids) -> {
            editAspect = Ui.checkedTag(g, 0);
            refreshEditPreview();
        });
        content.addView(aspect);
        content.addView(Ui.tonal(this, "↻  90° Ghumao (Rotate)", v -> {
            editRotation = (editRotation + 90) % 360;
            refreshEditPreview();
        }));

        content.addView(Ui.label(this, "3. Brightness / Contrast"));
        TextView bLabel = Ui.muted(this, "Brightness: " + editBrightness, 13);
        content.addView(bLabel);
        Slider bSlider = editSlider(editBrightness);
        bSlider.addOnChangeListener((s, value, fromUser) -> {
            editBrightness = (int) value;
            bLabel.setText("Brightness: " + editBrightness);
            refreshEditPreview();
        });
        content.addView(bSlider);
        TextView cLabel = Ui.muted(this, "Contrast: " + editContrast, 13);
        content.addView(cLabel);
        Slider cSlider = editSlider(editContrast);
        cSlider.addOnChangeListener((s, value, fromUser) -> {
            editContrast = (int) value;
            cLabel.setText("Contrast: " + editContrast);
            refreshEditPreview();
        });
        content.addView(cSlider);

        content.addView(Ui.label(this, "4. Save size"));
        ChipGroup kbChips = Ui.choiceChips(this,
                new String[]{"Original quality", "20 KB", "50 KB", "100 KB"}, editKbChoice);
        content.addView(kbChips);
        content.addView(Ui.primary(this, "✅  Edit Karke Save Karo", v -> {
            editKbChoice = Ui.checkedTag(kbChips, 0);
            final Uri uri = editUri;
            runTask("Photo edit save ho rahi hai...", () -> {
                Bitmap bmp = ImageTools.decodeSampled(this, uri, 2400);
                bmp = applyEdits(bmp);
                byte[] out;
                String detail;
                if (editKbChoice == 0) {
                    out = ImageTools.toJpeg(bmp, 92);
                    detail = "Size: " + (out.length / 1024) + " KB";
                } else {
                    int kb = editKbChoice == 1 ? 20 : editKbChoice == 2 ? 50 : 100;
                    out = ImageTools.compressToKb(bmp, kb);
                    detail = "Size: " + (out.length / 1024) + " KB (limit " + kb + " KB)";
                }
                String name = "edited-" + FileStore.stamp() + ".jpg";
                Uri saved = FileStore.save(this, name, "image/jpeg", out);
                return new Result(saved, name, "image/jpeg", detail);
            });
        }));
    }

    private Slider editSlider(int value) {
        Slider s = new Slider(this);
        s.setValueFrom(-100f);
        s.setValueTo(100f);
        s.setStepSize(1f);
        s.setValue(value);
        s.setContentDescription("Slider");
        return s;
    }

    private Bitmap applyEdits(Bitmap src) {
        Bitmap bmp = src;
        if (editAspect == 1) bmp = ImageTools.cropAspect(bmp, 1f);
        else if (editAspect == 2) bmp = ImageTools.cropAspect(bmp, 4f / 3f);
        else if (editAspect == 3) bmp = ImageTools.cropAspect(bmp, 16f / 9f);
        else if (editAspect == 4) bmp = ImageTools.cropAspect(bmp, 3f / 4f);
        bmp = ImageTools.rotate(bmp, editRotation);
        bmp = ImageTools.enhance(bmp, editBrightness, editContrast);
        return bmp;
    }

    private void refreshEditPreview() {
        if (editBase == null) return;
        View found = content.findViewWithTag("edit_preview");
        if (!(found instanceof ImageView)) return;
        ImageView preview = (ImageView) found;
        final int seq = ++editPreviewSeq;
        final Bitmap base = editBase;
        bg.execute(() -> {
            Bitmap out = applyEdits(base);
            runOnUiThread(() -> {
                if (seq == editPreviewSeq) preview.setImageBitmap(out);
            });
        });
    }

    // ================= tool: photo to PDF =================
    private void buildPhotoPdf() {
        content.addView(Ui.label(this, "1. Ek ya zyada photo chuno"));
        content.addView(Ui.tonal(this, "🖼️  Photos Chuno", v -> pickImages(REQ_PHOTOS_PDF, true)));
        if (pdfPhotos.isEmpty()) {
            content.addView(Ui.emptyState(this, "🖼️", "Abhi koi photo nahi chuni",
                    "Notes, documents ya receipts ki photo chuno — har photo ek page banegi."));
        } else {
            TextView count = Ui.text(this, pdfPhotos.size() + " photo chuni hain. Har photo ek page banegi.", 15, true);
            count.setPadding(0, dp(10), 0, dp(6));
            content.addView(count);
            HorizontalScrollView hs = new HorizontalScrollView(this);
            LinearLayout thumbs = Ui.row(this);
            int shown = Math.min(pdfPhotos.size(), 20);
            for (int i = 0; i < shown; i++) {
                ImageView iv = new ImageView(this);
                iv.setLayoutParams(new LinearLayout.LayoutParams(dp(72), dp(72)));
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                iv.setPadding(dp(2), dp(2), dp(2), dp(2));
                iv.setContentDescription("Photo " + (i + 1));
                iv.setImageURI(pdfPhotos.get(i));
                thumbs.addView(iv);
            }
            hs.addView(thumbs);
            content.addView(hs);
            content.addView(Ui.tonal(this, "🗑️  List Saaf Karo", v -> {
                pdfPhotos.clear();
                rebuildTool();
            }));
        }
        content.addView(Ui.label(this, "2. Page size"));
        ChipGroup sizeChips = Ui.choiceChips(this, new String[]{"A4", "Letter"}, ppPageSize);
        content.addView(sizeChips);
        content.addView(Ui.label(this, "3. Orientation"));
        ChipGroup orientChips = Ui.choiceChips(this,
                new String[]{"Seedha (Portrait)", "Aada (Landscape)"}, ppOrient);
        content.addView(orientChips);
        content.addView(Ui.label(this, "4. Kinara (Margin)"));
        ChipGroup marginChips = Ui.choiceChips(this,
                new String[]{"Bina margin", "Chhota", "Bada"}, ppMargin);
        content.addView(marginChips);
        content.addView(Ui.label(this, "5. Quality"));
        ChipGroup qualityChips = Ui.choiceChips(this,
                new String[]{"Chhota size", "Medium", "Best quality"}, ppQuality);
        content.addView(qualityChips);

        content.addView(Ui.primary(this, "📄  PDF Banao Aur Save Karo", v -> {
            if (pdfPhotos.isEmpty()) { toast("Pehle photo chuno"); return; }
            ppPageSize = Ui.checkedTag(sizeChips, 0);
            ppOrient = Ui.checkedTag(orientChips, 0);
            ppMargin = Ui.checkedTag(marginChips, 1);
            ppQuality = Ui.checkedTag(qualityChips, 1);
            final List<Uri> list = new ArrayList<>(pdfPhotos);
            final int marginPt = ppMargin == 0 ? 0 : ppMargin == 1 ? 18 : 36;
            runTask("PDF ban rahi hai...", () -> {
                byte[] out = PdfTools.photosToPdf(this, list, ppPageSize,
                        ppOrient == 1, marginPt, ppQuality);
                String name = "photos-" + FileStore.stamp() + ".pdf";
                Uri saved = FileStore.save(this, name, "application/pdf", out);
                return new Result(saved, name, "application/pdf",
                        list.size() + " page • " + (out.length / 1024) + " KB");
            });
        }));
    }

    // ================= tool: document scan =================
    private void buildScan() {
        content.addView(Ui.label(this, "Smart Scan (auto crop + saaf page)"));
        content.addView(Ui.muted(this,
                "Google ka document scanner khulega — page khud pehchan kar crop kar dega. "
                        + "Kai page ek saath scan karke seedha PDF milega.", 13));
        content.addView(Ui.primary(this, "📠  Smart Scan Shuru Karo", v -> startMlKitScan()));

        content.addView(Ui.label(this, "Ya camera se khud photo lo"));
        content.addView(Ui.muted(this,
                "Har page ki photo lo, zaroorat par ghumao, phir PDF banao.", 13));
        content.addView(Ui.tonal(this, "📸  Camera Se Page Lo", v -> startCameraCapture()));
        if (scanPages.isEmpty()) {
            content.addView(Ui.emptyState(this, "📠", "Abhi koi page nahi liya",
                    "Smart Scan ya camera se pehla page lo."));
        } else {
            TextView count = Ui.text(this, scanPages.size() + " page ready hain", 15, true);
            count.setPadding(0, dp(10), 0, dp(6));
            content.addView(count);
            for (int i = 0; i < scanPages.size(); i++) {
                final int idx = i;
                LinearLayout row = Ui.row(this);
                ImageView iv = new ImageView(this);
                iv.setLayoutParams(new LinearLayout.LayoutParams(dp(64), dp(64)));
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                iv.setContentDescription("Scan page " + (i + 1));
                iv.setImageURI(scanPages.get(i));
                row.addView(iv);
                TextView lbl = Ui.text(this, "  Page " + (i + 1)
                        + (scanRotations.get(i) != 0 ? " (" + scanRotations.get(i) + "°)" : ""), 14, false);
                row.addView(lbl);
                row.addView(Ui.small(this, "↻ Ghumao", v -> {
                    scanRotations.set(idx, (scanRotations.get(idx) + 90) % 360);
                    rebuildTool();
                }));
                row.addView(Ui.small(this, "Hatao", v -> {
                    scanPages.remove(idx);
                    scanRotations.remove(idx);
                    rebuildTool();
                }));
                content.addView(row);
            }
            content.addView(Ui.primary(this, "📄  In Pages Ki PDF Banao", v -> {
                final List<Uri> pages = new ArrayList<>(scanPages);
                final List<Integer> rots = new ArrayList<>(scanRotations);
                runTask("Scan PDF ban rahi hai...", () -> {
                    // Apply rotations by rendering each page to a temp JPEG first
                    List<Uri> ready = new ArrayList<>();
                    for (int i = 0; i < pages.size(); i++) {
                        if (rots.get(i) == 0) {
                            ready.add(pages.get(i));
                        } else {
                            Bitmap bmp = ImageTools.decodeSampled(this, pages.get(i), 2000);
                            bmp = ImageTools.rotate(bmp, rots.get(i));
                            File tmp = new File(getCacheDir(), "scan-rot-" + i + ".jpg");
                            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(tmp)) {
                                fos.write(ImageTools.toJpeg(bmp, 90));
                            }
                            ready.add(Uri.fromFile(tmp));
                        }
                    }
                    byte[] out = PdfTools.photosToPdf(this, ready, 0, false, 0, 2);
                    String name = "scan-" + FileStore.stamp() + ".pdf";
                    Uri saved = FileStore.save(this, name, "application/pdf", out);
                    return new Result(saved, name, "application/pdf",
                            pages.size() + " page • " + (out.length / 1024) + " KB");
                });
            }));
            content.addView(Ui.tonal(this, "🗑️  Saare Page Saaf Karo", v -> {
                scanPages.clear();
                scanRotations.clear();
                rebuildTool();
            }));
        }
    }

    private void startMlKitScan() {
        try {
            GmsDocumentScannerOptions options = new GmsDocumentScannerOptions.Builder()
                    .setGalleryImportAllowed(true)
                    .setPageLimit(20)
                    .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
                    .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
                    .build();
            GmsDocumentScanning.getClient(options)
                    .getStartScanIntent(this)
                    .addOnSuccessListener(intentSender -> {
                        try {
                            startIntentSenderForResult(intentSender, REQ_MLKIT_SCAN,
                                    null, 0, 0, 0);
                        } catch (IntentSender.SendIntentException e) {
                            toast("Scanner nahi khula — camera wala option use karo");
                        }
                    })
                    .addOnFailureListener(e ->
                            toast("Smart Scan is phone par nahi chala — camera wala option use karo"));
        } catch (Exception e) {
            toast("Smart Scan nahi chala — camera wala option use karo");
        }
    }

    private void handleMlKitScanResult(Intent data) {
        GmsDocumentScanningResult result = GmsDocumentScanningResult.fromActivityResultIntent(data);
        if (result == null || result.getPdf() == null) {
            status.setText("Scan se PDF nahi mili, dobara try karo.");
            return;
        }
        Uri pdfUri = result.getPdf().getUri();
        int pages = result.getPdf().getPageCount();
        runTask("Scan PDF save ho rahi hai...", () -> {
            String name = "scan-" + FileStore.stamp() + ".pdf";
            Uri saved;
            try (InputStream in = getContentResolver().openInputStream(pdfUri)) {
                if (in == null) throw new Exception("Scan file padh nahi paye");
                saved = FileStore.saveStream(this, name, "application/pdf", in);
            }
            return new Result(saved, name, "application/pdf", pages + " page scan hue");
        });
    }

    private void startCameraCapture() {
        try {
            File dir = new File(getCacheDir(), "scan");
            if (!dir.exists()) dir.mkdirs();
            File photo = new File(dir, "page-" + System.currentTimeMillis() + ".jpg");
            cameraOutUri = FileProvider.getUriForFile(this,
                    getPackageName() + ".fileprovider", photo);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, cameraOutUri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                    | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(i, REQ_CAMERA);
        } catch (Exception e) {
            toast("Camera nahi khula");
        }
    }

    // ================= tool: OCR =================
    private void buildOcr() {
        content.addView(Ui.label(this, "1. Photo chuno jisme text hai"));
        content.addView(Ui.tonal(this, "🔤  Photo Chuno", v -> pickImages(REQ_OCR_PHOTO, false)));
        if (ocrUri != null) content.addView(previewImage(ocrUri, 220));
        content.addView(Ui.label(this, "2. Text kis bhasha me hai?"));
        ChipGroup scriptChips = Ui.choiceChips(this,
                new String[]{"English", "Hindi (देवनागरी)"}, ocrScript);
        content.addView(scriptChips);
        content.addView(Ui.primary(this, "✨  Text Nikalo (OCR)", v -> {
            if (ocrUri == null) { toast("Pehle photo chuno"); return; }
            ocrScript = Ui.checkedTag(scriptChips, 0);
            runOcr();
        }));
        if (!ocrText.isEmpty()) {
            content.addView(Ui.label(this, "Nikla hua text"));
            EditText out = new EditText(this);
            out.setText(ocrText);
            out.setTextSize(15);
            out.setMinLines(6);
            out.setGravity(Gravity.TOP);
            out.setContentDescription("OCR se nikla text");
            content.addView(out);
            LinearLayout row = Ui.row(this);
            row.addView(Ui.small(this, "📋 Copy Karo", v -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("OCR text", out.getText().toString()));
                toast("Text copy ho gaya");
            }));
            row.addView(Ui.small(this, "Share Karo", v -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, out.getText().toString());
                startActivity(Intent.createChooser(i, "Text share karo"));
            }));
            row.addView(Ui.small(this, "💾 .txt Save", v -> {
                String text = out.getText().toString();
                runTask("Text save ho raha hai...", () -> {
                    String name = "text-" + FileStore.stamp() + ".txt";
                    Uri saved = FileStore.save(this, name, "text/plain",
                            text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    return new Result(saved, name, "text/plain", text.length() + " character");
                });
            }));
            content.addView(row);
        }
        TextView note = Ui.muted(this,
                "OCR phone par hi hota hai (offline). Saaf, seedhi photo par result sabse achha aata hai.", 12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    private void runOcr() {
        busy(true, "Text padha ja raha hai...");
        final Uri uri = ocrUri;
        final int script = ocrScript;
        bg.execute(() -> {
            try {
                Bitmap bmp = ImageTools.decodeSampled(this, uri, 2400);
                TextRecognizer recognizer = script == 1
                        ? TextRecognition.getClient(
                                new DevanagariTextRecognizerOptions.Builder().build())
                        : TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                recognizer.process(InputImage.fromBitmap(bmp, 0))
                        .addOnSuccessListener(text -> {
                            recognizer.close();
                            String result = text.getText().trim();
                            busy(false, result.isEmpty()
                                    ? "Photo me text nahi mila. Saaf photo try karo."
                                    : "✅ Text mil gaya!");
                            ocrText = result;
                            rebuildTool();
                            if (!result.isEmpty()) maybeShowInterstitial();
                        })
                        .addOnFailureListener(e -> {
                            recognizer.close();
                            busy(false, "❌ OCR nahi chala: " + e.getMessage());
                        });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ " + e.getMessage()));
            }
        });
    }

    // ================= tool: PDF compress =================
    private void buildCompress() {
        content.addView(Ui.label(this, "1. PDF chuno jiska size kam karna hai"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno", v -> pickPdfs(REQ_COMPRESS_PDF, false)));
        content.addView(pickedName(compressUri, "Abhi koi PDF nahi chuni."));
        content.addView(Ui.label(this, "2. Quality chuno"));
        ChipGroup qualityChips = Ui.choiceChips(this,
                new String[]{"Chhota size (form upload)", "Medium", "Achhi quality"}, compressQuality);
        content.addView(qualityChips);
        content.addView(Ui.primary(this, "✅  Compress Karke Save Karo", v -> {
            if (compressUri == null) { toast("Pehle PDF chuno"); return; }
            compressQuality = Ui.checkedTag(qualityChips, 0);
            final Uri uri = compressUri;
            runTask("PDF compress ho rahi hai, thoda time lagega...", () -> {
                byte[] out = PdfTools.compress(this, uri, compressQuality);
                String name = "compressed-" + FileStore.stamp() + ".pdf";
                Uri saved = FileStore.save(this, name, "application/pdf", out);
                return new Result(saved, name, "application/pdf",
                        "Naya size: " + (out.length / 1024) + " KB");
            });
        }));
        TextView note = Ui.muted(this,
                "Note: compress karne par PDF ke page photo jaise ban jate hain. Scan ki hui PDF ke liye best hai.", 12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    // ================= tool: PDF merge =================
    private void buildMerge() {
        content.addView(Ui.label(this, "1. 2 ya zyada PDF chuno (order wahi rahega)"));
        content.addView(Ui.tonal(this, "🔗  PDFs Chuno", v -> pickPdfs(REQ_MERGE_PDFS, true)));
        if (mergeUris.isEmpty()) {
            content.addView(Ui.emptyState(this, "🔗", "Abhi koi PDF nahi chuni",
                    "Kam se kam 2 PDF chuno — upar wali pehle aayegi."));
        } else {
            for (int i = 0; i < mergeUris.size(); i++) {
                final int idx = i;
                LinearLayout row = Ui.row(this);
                TextView lbl = Ui.text(this, (i + 1) + ". "
                        + FileStore.displayName(this, mergeUris.get(i)), 14, false);
                lbl.setLayoutParams(new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1));
                row.addView(lbl);
                row.addView(Ui.small(this, "↑", v -> {
                    if (idx > 0) {
                        Uri t = mergeUris.get(idx - 1);
                        mergeUris.set(idx - 1, mergeUris.get(idx));
                        mergeUris.set(idx, t);
                        rebuildTool();
                    }
                }));
                row.addView(Ui.small(this, "Hatao", v -> {
                    mergeUris.remove(idx);
                    rebuildTool();
                }));
                content.addView(row);
            }
            content.addView(Ui.tonal(this, "🗑️  List Saaf Karo", v -> {
                mergeUris.clear();
                rebuildTool();
            }));
        }
        content.addView(Ui.primary(this, "🔗  Merge Karke Ek PDF Banao", v -> {
            if (mergeUris.size() < 2) { toast("Kam se kam 2 PDF chuno"); return; }
            final List<Uri> list = new ArrayList<>(mergeUris);
            runTask("PDF merge ho rahi hai...", () -> {
                byte[] out = PdfTools.merge(this, list);
                String name = "merged-" + FileStore.stamp() + ".pdf";
                Uri saved = FileStore.save(this, name, "application/pdf", out);
                return new Result(saved, name, "application/pdf",
                        list.size() + " PDF mili • " + (out.length / 1024) + " KB");
            });
        }));
    }

    // ================= tool: PDF split =================
    private void buildSplit() {
        content.addView(Ui.label(this, "1. PDF chuno"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno", v -> pickPdfs(REQ_SPLIT_PDF, false)));
        content.addView(pickedName(splitUri, "Abhi koi PDF nahi chuni."));
        if (splitPages > 0) {
            content.addView(Ui.muted(this, "Is PDF me kul " + splitPages + " page hain.", 13));
        }
        content.addView(Ui.label(this, "2. Kaun se page alag karne hain?"));
        Ui.Field from = Ui.field(this, "Page number se (jaise 2)", InputType.TYPE_CLASS_NUMBER);
        Ui.Field to = Ui.field(this, "Page number tak (jaise 5)", InputType.TYPE_CLASS_NUMBER);
        if (splitPages > 0) {
            from.edit.setText("1");
            to.edit.setText(String.valueOf(splitPages));
        }
        content.addView(from.layout);
        content.addView(to.layout);
        content.addView(Ui.primary(this, "✂️  Split Karke Save Karo", v -> {
            if (splitUri == null) { toast("Pehle PDF chuno"); return; }
            int f, t;
            try {
                f = Integer.parseInt(from.value());
                t = Integer.parseInt(to.value());
            } catch (Exception e) {
                toast("Page number sahi likho");
                return;
            }
            final Uri uri = splitUri;
            runTask("PDF split ho rahi hai...", () -> {
                byte[] out = PdfTools.split(this, uri, f, t);
                String name = "pages-" + f + "-" + t + "-" + FileStore.stamp() + ".pdf";
                Uri saved = FileStore.save(this, name, "application/pdf", out);
                return new Result(saved, name, "application/pdf",
                        "Page " + f + " se " + t + " • " + (out.length / 1024) + " KB");
            });
        }));
    }

    private void loadSplitPageCount() {
        if (splitUri == null) return;
        final Uri uri = splitUri;
        bg.execute(() -> {
            try {
                int n = PdfTools.pageCountPdfBox(this, uri);
                runOnUiThread(() -> {
                    splitPages = n;
                    if ("split".equals(openTool)) rebuildTool();
                });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ " + e.getMessage()));
            }
        });
    }

    // ================= tool: PDF pages editor =================
    private void buildPages() {
        content.addView(Ui.label(this, "1. PDF chuno"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno", v -> pickPdfs(REQ_PAGES_PDF, false)));
        content.addView(pickedName(pagesUri, "Abhi koi PDF nahi chuni."));
        if (pagesUri == null) {
            content.addView(Ui.emptyState(this, "📑", "PDF chuno, page sajao",
                    "Har page ko ghumao, hatao ya upar-neeche karke order badlo."));
            return;
        }
        if (pagesLoading) {
            content.addView(Ui.muted(this, "Page load ho rahe hain…", 14));
            return;
        }
        if (pageOps.isEmpty()) {
            content.addView(Ui.muted(this, "Page load nahi hue. PDF dobara chuno.", 14));
            return;
        }
        content.addView(Ui.label(this, "2. Page sajao (↑ ↓ order, ↻ rotate, Delete hatao)"));
        for (int i = 0; i < pageOps.size(); i++) {
            final int idx = i;
            PdfTools.PageOp op = pageOps.get(i);
            MaterialCardView card = Ui.card(this);
            LinearLayout row = Ui.row(this);
            row.setPadding(dp(10), dp(8), dp(10), dp(8));
            if (op.deleted) row.setAlpha(0.35f);
            ImageView iv = new ImageView(this);
            iv.setLayoutParams(new LinearLayout.LayoutParams(dp(56), dp(72)));
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            iv.setContentDescription("Page " + (op.index + 1) + " thumbnail");
            if (idx < pageThumbs.size() && pageThumbs.get(idx) != null) {
                iv.setImageBitmap(pageThumbs.get(idx));
            }
            row.addView(iv);
            TextView lbl = Ui.text(this, "  Page " + (op.index + 1)
                    + (op.rotation != 0 ? "\n  ↻ " + op.rotation + "°" : "")
                    + (op.deleted ? "\n  (delete hoga)" : ""), 14, true);
            lbl.setLayoutParams(new LinearLayout.LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            row.addView(lbl);
            row.addView(Ui.small(this, "↑", v -> movePage(idx, -1)));
            row.addView(Ui.small(this, "↓", v -> movePage(idx, 1)));
            row.addView(Ui.small(this, "↻", v -> {
                op.rotation = (op.rotation + 90) % 360;
                rebuildTool();
            }));
            row.addView(Ui.small(this, op.deleted ? "Wapas" : "Delete", v -> {
                op.deleted = !op.deleted;
                rebuildTool();
            }));
            card.addView(row);
            content.addView(card);
        }
        content.addView(Ui.primary(this, "✅  Nayi PDF Save Karo", v -> {
            final Uri uri = pagesUri;
            final List<PdfTools.PageOp> ops = new ArrayList<>(pageOps);
            runTask("Nayi PDF ban rahi hai...", () -> {
                byte[] out = PdfTools.applyPageOps(this, uri, ops);
                String name = "pages-edited-" + FileStore.stamp() + ".pdf";
                Uri saved = FileStore.save(this, name, "application/pdf", out);
                long kept = ops.stream().filter(o -> !o.deleted).count();
                return new Result(saved, name, "application/pdf",
                        kept + " page • " + (out.length / 1024) + " KB");
            });
        }));
    }

    private void movePage(int idx, int dir) {
        int target = idx + dir;
        if (target < 0 || target >= pageOps.size()) return;
        PdfTools.PageOp t = pageOps.get(target);
        pageOps.set(target, pageOps.get(idx));
        pageOps.set(idx, t);
        if (target < pageThumbs.size() && idx < pageThumbs.size()) {
            Bitmap b = pageThumbs.get(target);
            pageThumbs.set(target, pageThumbs.get(idx));
            pageThumbs.set(idx, b);
        }
        rebuildTool();
    }

    private void loadPageThumbs() {
        if (pagesUri == null || pagesLoading) return;
        pagesLoading = true;
        busy(true, "PDF ke page load ho rahe hain...");
        final Uri uri = pagesUri;
        bg.execute(() -> {
            try {
                int total = PdfTools.rendererPageCount(this, uri);
                if (total > 150) {
                    throw new Exception("Is PDF me " + total + " page hain. "
                            + "Page editor 150 page tak ki PDF ke liye hai — pehle Split se chhota hissa alag karo.");
                }
                List<Bitmap> thumbs = PdfTools.thumbnails(this, uri, 180, 150);
                runOnUiThread(() -> {
                    pagesLoading = false;
                    busy(false, "");
                    pageThumbs = thumbs;
                    pageOps = new ArrayList<>();
                    for (int i = 0; i < total; i++) pageOps.add(new PdfTools.PageOp(i));
                    if ("pages".equals(openTool)) rebuildTool();
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    pagesLoading = false;
                    busy(false, "❌ " + e.getMessage());
                    if ("pages".equals(openTool)) rebuildTool();
                });
            }
        });
    }

    // ================= tool: PDF to images =================
    private void buildPdfImg() {
        content.addView(Ui.label(this, "1. PDF chuno"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno", v -> pickPdfs(REQ_PDFIMG_PDF, false)));
        content.addView(pickedName(pdfImgUri, "Abhi koi PDF nahi chuni."));
        content.addView(Ui.label(this, "2. Photo quality"));
        ChipGroup qualityChips = Ui.choiceChips(this,
                new String[]{"Medium", "Achhi", "Best (badi file)"}, pdfImgQuality);
        content.addView(qualityChips);
        content.addView(Ui.primary(this, "🌄  Har Page Ki JPG Banao", v -> {
            if (pdfImgUri == null) { toast("Pehle PDF chuno"); return; }
            pdfImgQuality = Ui.checkedTag(qualityChips, 1);
            final Uri uri = pdfImgUri;
            busy(true, "Page photo ban rahe hain...");
            bg.execute(() -> {
                try {
                    List<byte[]> images = PdfTools.pdfToImages(this, uri, pdfImgQuality);
                    String stamp = FileStore.stamp();
                    Uri last = null;
                    String lastName = "";
                    for (int i = 0; i < images.size(); i++) {
                        lastName = "pdf-page-" + (i + 1) + "-" + stamp + ".jpg";
                        last = FileStore.save(this, lastName, "image/jpeg", images.get(i));
                    }
                    final Uri fLast = last;
                    final String fName = lastName;
                    final int count = images.size();
                    runOnUiThread(() -> {
                        busy(false, "✅ " + count + " photo Downloads me save hain.");
                        showResultDialog(new Result(fLast, fName, "image/jpeg",
                                "Kul " + count + " page ki photo bani (pdf-page-1, 2, …)"));
                    });
                } catch (Exception e) {
                    runOnUiThread(() -> busy(false, "❌ " + e.getMessage()));
                }
            });
        }));
        TextView note = Ui.muted(this,
                "Har page ek alag JPG photo banegi aur Downloads me save hogi.", 12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    // ================= tools: password protect / unlock =================
    private void buildPassword(boolean protect) {
        content.addView(Ui.label(this, "1. PDF chuno"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno",
                v -> pickPdfs(protect ? REQ_PROTECT_PDF : REQ_UNLOCK_PDF, false)));
        content.addView(pickedName(protect ? protectUri : unlockUri, "Abhi koi PDF nahi chuni."));
        content.addView(Ui.label(this, protect
                ? "2. Password rakho (kam se kam 4 character)"
                : "2. PDF ka current password dalo"));
        Ui.Field pass = Ui.field(this, "Password",
                InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        content.addView(pass.layout);
        Ui.Field confirm = null;
        if (protect) {
            confirm = Ui.field(this, "Password dobara likho",
                    InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
            content.addView(confirm.layout);
        }
        final Ui.Field confirmField = confirm;
        content.addView(Ui.primary(this,
                protect ? "🔒  Password Lagakar Save Karo" : "🔓  Password Hatakar Save Karo", v -> {
                    Uri uri = protect ? protectUri : unlockUri;
                    if (uri == null) { toast("Pehle PDF chuno"); return; }
                    String pw = pass.value();
                    if (pw.isEmpty()) { toast("Password dalo"); return; }
                    if (protect && !pw.equals(confirmField.value())) {
                        toast("Dono password ek jaise nahi hain");
                        return;
                    }
                    runTask(protect ? "Password lag raha hai..." : "Password hat raha hai...", () -> {
                        byte[] out = protect
                                ? PdfTools.protect(this, uri, pw)
                                : PdfTools.removePassword(this, uri, pw);
                        String name = (protect ? "protected-" : "unlocked-")
                                + FileStore.stamp() + ".pdf";
                        Uri saved = FileStore.save(this, name, "application/pdf", out);
                        return new Result(saved, name, "application/pdf",
                                (out.length / 1024) + " KB");
                    });
                }));
        TextView note = Ui.muted(this, protect
                ? "Password yaad rakhna — bhool gaye to PDF nahi khulegi. Original PDF waise ki waisi rahegi, nayi copy banti hai."
                : "Sirf apni PDF ka password hatao, sahi password dalne par hi hatega. Original file nahi badalti, nayi copy banti hai.", 12);
        note.setPadding(0, dp(8), 0, 0);
        content.addView(note);
    }

    // ================= tool: PDF preview =================
    private void buildPreview() {
        content.addView(Ui.label(this, "PDF chuno, page dekho"));
        content.addView(Ui.tonal(this, "📄  PDF Chuno", v -> pickPdfs(REQ_PREVIEW_PDF, false)));
        content.addView(pickedName(previewUri, "Abhi koi PDF nahi chuni."));
        if (previewUri == null) {
            content.addView(Ui.emptyState(this, "👀", "PDF ke page yahan dikhenge",
                    "Kisi page par tap karo to bada preview khulega."));
            return;
        }
        if (previewLoading) {
            content.addView(Ui.muted(this, "Preview ban raha hai…", 14));
            return;
        }
        if (previewThumbs.isEmpty()) {
            content.addView(Ui.tonal(this, "Preview Banao", v -> loadPreviewThumbs()));
            return;
        }
        content.addView(Ui.muted(this, previewThumbs.size()
                + " page. Bada dekhne ke liye page par tap karo.", 13));
        for (int i = 0; i < previewThumbs.size(); i += 3) {
            LinearLayout row = Ui.row(this);
            row.setGravity(Gravity.TOP);
            for (int j = i; j < Math.min(i + 3, previewThumbs.size()); j++) {
                final int pageIdx = j;
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setLayoutParams(new LinearLayout.LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1));
                cell.setPadding(dp(4), dp(6), dp(4), dp(6));
                ImageView iv = new ImageView(this);
                iv.setAdjustViewBounds(true);
                iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
                iv.setImageBitmap(previewThumbs.get(j));
                iv.setContentDescription("Page " + (j + 1) + " preview");
                iv.setClickable(true);
                iv.setMinimumHeight(dp(48));
                iv.setOnClickListener(v -> showPageDialog(pageIdx));
                cell.addView(iv);
                TextView lbl = Ui.muted(this, "Page " + (j + 1), 12);
                lbl.setGravity(Gravity.CENTER);
                cell.addView(lbl);
                row.addView(cell);
            }
            content.addView(row);
        }
    }

    private void loadPreviewThumbs() {
        if (previewUri == null || previewLoading) return;
        previewLoading = true;
        busy(true, "Preview ban raha hai...");
        final Uri uri = previewUri;
        bg.execute(() -> {
            try {
                List<Bitmap> thumbs = PdfTools.thumbnails(this, uri, 320, 200);
                runOnUiThread(() -> {
                    previewLoading = false;
                    busy(false, "");
                    previewThumbs = thumbs;
                    if ("preview".equals(openTool)) rebuildTool();
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    previewLoading = false;
                    busy(false, "❌ " + e.getMessage());
                    if ("preview".equals(openTool)) rebuildTool();
                });
            }
        });
    }

    private void showPageDialog(int pageIdx) {
        if (previewUri == null) return;
        busy(true, "Page " + (pageIdx + 1) + " khul raha hai...");
        final Uri uri = previewUri;
        bg.execute(() -> {
            try {
                Bitmap bmp = PdfTools.renderPage(this, uri, pageIdx, 1000);
                runOnUiThread(() -> {
                    busy(false, "");
                    ImageView iv = new ImageView(this);
                    iv.setAdjustViewBounds(true);
                    iv.setImageBitmap(bmp);
                    iv.setContentDescription("Page " + (pageIdx + 1));
                    ScrollView sv = new ScrollView(this);
                    sv.addView(iv);
                    new MaterialAlertDialogBuilder(this)
                            .setTitle("Page " + (pageIdx + 1))
                            .setView(sv)
                            .setPositiveButton("Band Karo", null)
                            .show();
                });
            } catch (Exception e) {
                runOnUiThread(() -> busy(false, "❌ " + e.getMessage()));
            }
        });
    }
}
