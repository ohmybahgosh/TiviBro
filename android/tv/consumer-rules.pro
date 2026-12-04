# Kept through the app's release shrinking (R8), as they're reached by name, not by code:
# the app's TvApp (TvHooks finds it with Class.forName), the page's bridge methods, and Node's JNI entry.
-keep class * implements app.tivibro.tv.TvApp { <init>(); }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keep class app.tivibro.tv.NodeRunner { native <methods>; }
