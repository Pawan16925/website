package in.photopdfdost.app;

import android.content.Context;
import android.graphics.Typeface;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.chip.Chip;
import com.google.android.material.chip.ChipGroup;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;

/** Small programmatic Material 3 building blocks shared by every screen. */
final class Ui {
    private Ui() {}

    static int dp(Context c, int v) {
        return (int) (v * c.getResources().getDisplayMetrics().density);
    }

    static int colorAttr(Context c, int attr) {
        TypedValue tv = new TypedValue();
        c.getTheme().resolveAttribute(attr, tv, true);
        return tv.data;
    }

    static TextView text(Context c, String s, float sp, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        if (bold) t.setTypeface(null, Typeface.BOLD);
        t.setTextColor(colorAttr(c, com.google.android.material.R.attr.colorOnSurface));
        return t;
    }

    static TextView muted(Context c, String s, float sp) {
        TextView t = text(c, s, sp, false);
        t.setTextColor(colorAttr(c, com.google.android.material.R.attr.colorOnSurfaceVariant));
        return t;
    }

    static TextView label(Context c, String s) {
        TextView t = text(c, s, 15, true);
        t.setPadding(0, dp(c, 16), 0, dp(c, 6));
        return t;
    }

    static MaterialButton primary(Context c, String s, View.OnClickListener l) {
        MaterialButton b = new MaterialButton(c);
        b.setText(s);
        b.setTextSize(16);
        b.setMinHeight(dp(c, 52));
        b.setCornerRadius(dp(c, 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(c, 12), 0, dp(c, 4));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        b.setContentDescription(s);
        return b;
    }

    static MaterialButton tonal(Context c, String s, View.OnClickListener l) {
        MaterialButton b = new MaterialButton(c, null,
                com.google.android.material.R.attr.materialButtonTonalStyle);
        b.setText(s);
        b.setTextSize(15);
        b.setMinHeight(dp(c, 48));
        b.setCornerRadius(dp(c, 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(c, 8), 0, dp(c, 4));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        b.setContentDescription(s);
        return b;
    }

    static MaterialButton small(Context c, String s, View.OnClickListener l) {
        MaterialButton b = new MaterialButton(c, null,
                com.google.android.material.R.attr.materialButtonOutlinedStyle);
        b.setText(s);
        b.setTextSize(13);
        b.setMinHeight(dp(c, 48));
        b.setMinWidth(dp(c, 48));
        b.setCornerRadius(dp(c, 12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(c, 2), dp(c, 2), dp(c, 2), dp(c, 2));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        b.setContentDescription(s);
        return b;
    }

    static MaterialCardView card(Context c) {
        MaterialCardView card = new MaterialCardView(c);
        card.setRadius(dp(c, 18));
        card.setCardElevation(dp(c, 1));
        card.setStrokeWidth(dp(c, 1));
        card.setStrokeColor(colorAttr(c, com.google.android.material.R.attr.colorOutlineVariant));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(c, 6), 0, dp(c, 6));
        card.setLayoutParams(lp);
        return card;
    }

    static LinearLayout column(Context c, int padDp) {
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(c, padDp), dp(c, padDp), dp(c, padDp), dp(c, padDp));
        return col;
    }

    static LinearLayout row(Context c) {
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    /** Single-choice chips; returns group, read checked chip tag via checkedTag(). */
    static ChipGroup choiceChips(Context c, String[] labels, int checkedIndex) {
        ChipGroup g = new ChipGroup(c);
        g.setSingleSelection(true);
        g.setSelectionRequired(true);
        for (int i = 0; i < labels.length; i++) {
            Chip chip = new Chip(c);
            chip.setText(labels[i]);
            chip.setCheckable(true);
            chip.setTag(i);
            chip.setMinHeight(dp(c, 48));
            chip.setContentDescription(labels[i]);
            g.addView(chip);
            if (i == checkedIndex) chip.setChecked(true);
        }
        return g;
    }

    static int checkedTag(ChipGroup g, int fallback) {
        int id = g.getCheckedChipId();
        if (id == View.NO_ID) return fallback;
        View v = g.findViewById(id);
        if (v == null || !(v.getTag() instanceof Integer)) return fallback;
        return (Integer) v.getTag();
    }

    static class Field {
        final TextInputLayout layout;
        final TextInputEditText edit;
        Field(TextInputLayout l, TextInputEditText e) { layout = l; edit = e; }
        String value() {
            return edit.getText() == null ? "" : edit.getText().toString().trim();
        }
    }

    static Field field(Context c, String hint, int inputType) {
        android.content.Context themed = new android.view.ContextThemeWrapper(c,
                com.google.android.material.R.style.Widget_Material3_TextInputLayout_OutlinedBox);
        TextInputLayout layout = new TextInputLayout(themed);
        layout.setHint(hint);
        TextInputEditText edit = new TextInputEditText(layout.getContext());
        edit.setInputType(inputType);
        edit.setMinHeight(dp(c, 52));
        layout.addView(edit);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(c, 8), 0, dp(c, 4));
        layout.setLayoutParams(lp);
        return new Field(layout, edit);
    }

    static TextView emptyState(Context c, String emoji, String title, String sub) {
        TextView t = new TextView(c);
        t.setText(emoji + "\n\n" + title + "\n" + sub);
        t.setTextSize(15);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(c, 24), dp(c, 40), dp(c, 24), dp(c, 40));
        t.setTextColor(colorAttr(c, com.google.android.material.R.attr.colorOnSurfaceVariant));
        return t;
    }
}
