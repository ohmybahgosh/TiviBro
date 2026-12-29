/* The TV face (TiviBro itself on an Android TV, Google TV or Fire OS box): a library the phone app takes in only
   when the TV face is turned on (TB_TV=1 or -PtvFace=1, see app/build.gradle.kts).  Off, the APK is today's phone
   app with none of this inside.

   What it holds: TvActivity (a full-screen WebView showing the TV app, app/ copied in at build time), HelperService
   (the network helper, service/ copied in, run by the Node built into nodejs-mobile in a process of its own) and
   the small C++ glue that starts that Node. */
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

// nodejs-mobile's Android build: Node 18 as a shared library for each CPU, with its headers.  Downloaded once
// and checked against this hash (a changed file fails the build rather than ship something unknown).  Our own build
// of their 16 KB page fix (.github/workflows/nodejs-mobile.yml, release nodejs-mobile-18.20.4-tb1): Google Play
// refuses production builds whose libraries aren't 16 KB aligned, and nodejs-mobile's v18.20.4 release isn't.
val nodeVersion = "18.20.4"
val nodeBuild = "nodejs-mobile-18.20.4-tb1"
val nodeZipSha256 = "6e19fcc93d323740d0512814add656a5162c636be34eda0855d9e68fffe466f9"
val nodeDir = layout.buildDirectory.dir("nodejs-mobile").get().asFile

android {
    namespace = "app.tivibro.tv"
    compileSdk = 36
    ndkVersion = "27.2.12479018"

    defaultConfig {
        minSdk = 26
        consumerProguardFiles("consumer-rules.pro")
        // Phones and boxes are ARM; x86_64 is for the Android TV emulator.  TB_TV_ABIS (comma separated) narrows it,
        // for a smaller test APK.
        ndk { abiFilters += (System.getenv("TB_TV_ABIS") ?: "arm64-v8a,armeabi-v7a,x86_64").split(",").map { it.trim() } }
        // 16 KB pages (Play requires it for production): the glue library is linked for them, and libnode.so is our
        // 16 KB build (nodeBuild above).
        externalNativeBuild { cmake { arguments += listOf("-DNODE_DIR=" + nodeDir.absolutePath, "-DANDROID_STL=c++_shared", "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON") } }
    }
    externalNativeBuild { cmake { path = file("src/main/cpp/CMakeLists.txt"); version = "3.22.1" } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // libnode.so goes in beside the glue; the TV app and the helper go in as assets.
    sourceSets["main"].jniLibs.srcDir(File(nodeDir, "bin"))
    // The converter (ffmpeg) and the SMB reader, the TV's own static ARM builds, as lib*.so so Android unpacks them
    // where an app may run programs (nativeLibraryDir): see bundleTools below and HelperService.kt.
    sourceSets["main"].jniLibs.srcDir(layout.buildDirectory.dir("nativeTools"))
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/tvAssets"))
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/tvLicenses"))
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.13.1")
    // The phone app's version, so both resolve to the one copy.
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // The box's own player (BoxPlayer.kt): MPEG-TS and MP4/MKV in the core, HLS and DASH as their own modules.
    implementation("androidx.media3:media3-exoplayer:1.11.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.11.1")
    implementation("androidx.media3:media3-exoplayer-dash:1.11.1")
    // The box's home screen rows (HomeRows.kt): Continue watching (Watch Next) and a Favorites channel.
    implementation("androidx.tvprovider:tvprovider:1.1.0")
}

/* nodejs-mobile, fetched and checked (see nodeZipSha256), unpacked to build/nodejs-mobile (bin/<abi>/libnode.so,
   include/node). */
val fetchNode by tasks.registering {
    val zip = File(nodeDir.parentFile, "$nodeBuild-android.zip")
    outputs.dir(nodeDir)
    doLast {
        if (File(nodeDir, "bin/arm64-v8a/libnode.so").exists()) return@doLast
        if (!zip.exists()) {
            zip.parentFile.mkdirs()
            uri("https://github.com/ohmybahgosh/TiviBro/releases/download/$nodeBuild/$nodeBuild-android.zip")
                .toURL().openStream().use { input -> zip.outputStream().use { input.copyTo(it) } }
        }
        val sum = MessageDigest.getInstance("SHA-256").digest(zip.readBytes()).joinToString("") { "%02x".format(it) }
        if (sum != nodeZipSha256) { zip.delete(); throw GradleException("nodejs-mobile zip has the wrong SHA-256: $sum") }
        project.copy { from(zipTree(zip)); into(nodeDir) }
    }
}

/* The TV app (app/) and the helper (service/) as assets, under web/ and helper/.  The helper's big optional parts
   (the converter, the SMB program, the screensaver footage data) stay out: they are fetched when needed, as on a TV. */
// The release's version (TB_VERSION_NAME, "0.6.0-alpha.280" on a tag) written into the TV app's log.js, as the Release
// workflow does for the webOS package: without it a box said only "0.6.0" in Settings and reports.
val tbVersion = (System.getenv("TB_VERSION_NAME") ?: "").takeIf { Regex("^\\d+\\.\\d+\\.\\d+([-.][\\w.]+)?$").matches(it) } ?: ""
val copyTvAssets by tasks.registering(Copy::class) {
    into(layout.buildDirectory.dir("generated/tvAssets"))
    inputs.property("tbVersion", tbVersion)
    from("../../app") {
        into("web")
        if (tbVersion.isNotEmpty()) filesMatching("js/log.js") {
            filter { line -> if (line.startsWith("var TIVIBRO_VERSION = ")) "var TIVIBRO_VERSION = '$tbVersion';" else line }
        }
    }
    // TiviBro's license and the third-party notices beside index.html, as in the TV package (scripts/_common.sh); the
    // licenses of what only the box carries go with the converter's and SMB reader's (assets/licenses: Node.js's
    // text, since nodejs-mobile ships none of its own).
    from("../../LICENSE") { into("web"); rename { "LICENSE.txt" } }
    from("../../THIRD-PARTY-NOTICES.md") { into("web") }
    from("licenses") { into("licenses") }
    from("../../service") {
        into("helper")
        exclude("data/**", "ffmpeg-bundle/**", "smb-bundle/**", "node_modules/**", "companion.json", "*.log")
    }
    // The page's scripts as one file: a WebView fetches and compiles each one again at every start.
    val join = File(rootProject.projectDir.parentFile, "scripts/bundle-scripts.js")
    inputs.file(join)
    doLast { project.exec { commandLine("node", join.absolutePath, File(destinationDir, "web").absolutePath) } }
}

/* The audio converter and the SMB reader: the same releases the TV package carries (scripts/ffmpeg/bundle.sh and
   scripts/smb/bundle.sh fetch them, checked against the SHA-256 in service/ffmpeg.js and smb.js), unpacked for each
   ARM CPU as libtivibro_ffmpeg.so and libtivibro_smb.so.  The converter's own Android builds when the release has them
   (tools/ffmpeg-android, from bundle.sh); the SMB reader is the TV's static build, which runs on Android as it is.
   Their licences go in beside the TV app (assets/licenses). */
val bundleTools by tasks.registering {
    val out = layout.buildDirectory.dir("nativeTools").get().asFile
    val lic = layout.buildDirectory.dir("generated/tvLicenses/licenses").get().asFile
    outputs.dirs(out, lic)
    doLast {
        val root = rootProject.projectDir.parentFile
        listOf("ffmpeg", "smb").forEach { tool ->
            val bundle = File(root, "service/$tool-bundle")
            if (!File(bundle, "tivibro-$tool-aarch64.gz").exists()) {
                project.exec { commandLine("bash", File(root, "scripts/$tool/bundle.sh").absolutePath) }
            }
            mapOf("arm64-v8a" to "aarch64", "armeabi-v7a" to "armv7").forEach { (abi, arch) ->
                /* The converter's Android build (NDK, Android's own C library) when there is one: the static musl one
                   was killed with SIGSYS on a Fire TV on Android 9 (issue #486).  Else the TV's static build. */
                val own = File(root, "tools/ffmpeg-android/tivibro-$tool-android-$arch.gz")
                val gz = if (tool == "ffmpeg" && own.exists()) own else File(bundle, "tivibro-$tool-$arch.gz")
                if (!gz.exists()) return@forEach                       // not published yet (the SMB reader can be): left out
                val dest = File(out, "$abi/libtivibro_$tool.so").apply { parentFile.mkdirs() }
                GZIPInputStream(gz.inputStream()).use { input -> dest.outputStream().use { input.copyTo(it) } }
            }
            bundle.listFiles { f -> !f.name.endsWith(".gz") }?.forEach { f -> f.copyTo(File(lic, "$tool/${f.name}"), overwrite = true) }
        }
    }
}

tasks.named("preBuild") { dependsOn(fetchNode, copyTvAssets, bundleTools) }
tasks.matching { it.name.startsWith("configureCMake") || it.name.startsWith("buildCMake") }.configureEach { dependsOn(fetchNode) }
