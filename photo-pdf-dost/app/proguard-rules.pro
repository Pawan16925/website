# Photo PDF Dost release rules.
# AdMob, UMP, Material and ML Kit ship their own consumer rules.

# PDFBox-Android uses reflection for font/encoding resources; keep it intact.
-keep class com.tom_roush.** { *; }
-keep interface com.tom_roush.** { *; }
-dontwarn com.tom_roush.**
-dontwarn org.apache.**
-keepattributes Signature, InnerClasses, EnclosingMethod
