plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// CI passes the version (from the TiviBro tag) and, for releases, the signing key.
val tbVersionName = System.getenv("TB_VERSION_NAME") ?: "0.1.0-dev"
val tbVersionCode = (System.getenv("TB_VERSION_CODE") ?: "1").toInt()
val releaseStore = System.getenv("TB_KEYSTORE")
// TB_STORE=play: the Google Play build.  Play updates the app itself, so it leaves out updating in place from
// GitHub (update/Updater.kt) and the permission to install apps.  Everything else is the same as the APK.
val tbStore = System.getenv("TB_STORE") ?: "github"
val forPlay = tbStore == "play"
// TB_TV=1 (or -PtvFace=1): the TV face goes in too (android/tv: TiviBro itself on an Android TV box).  Off by default
// while it's being built, so the released phone app has none of it.
val tvFace = System.getenv("TB_TV") == "1" || (project.findProperty("tvFace")?.toString() == "1")
// TB_PLAY_TV=1: the bundle for Google Play's Android TV track (with TB_TV=1 and TB_STORE=play): leanback required, so
// Play gives it to TVs and boxes only, while phones keep the phone bundle on the other tracks.
val playTv = System.getenv("TB_PLAY_TV") == "1"

android {
    namespace = "app.tivibro.phone"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.tivibro.phone"
        minSdk = 26
        targetSdk = 36
        versionCode = tbVersionCode
        versionName = tbVersionName
        buildConfigField("boolean", "SELF_UPDATE", if (forPlay) "false" else "true")
        buildConfigField("String", "STORE", "\"$tbStore\"")
        buildConfigField("boolean", "TV_FACE", if (tvFace) "true" else "false")
        // The TV face's Node, for these CPUs only when TB_TV_ABIS names them (a smaller test APK).
        if (tvFace) System.getenv("TB_TV_ABIS")?.let { abis -> ndk { abiFilters += abis.split(",").map { it.trim() } } }
    }

    signingConfigs {
        // The same debug key everywhere (committed, like Android's own debug key: it proves nothing),
        // so a newer test build installs over an older one.
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        if (releaseStore != null) {
            create("release") {
                storeFile = file(releaseStore)
                storePassword = System.getenv("TB_KEYSTORE_PASS")
                keyAlias = System.getenv("TB_KEY_ALIAS")
                keyPassword = System.getenv("TB_KEY_PASS")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = if (releaseStore != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
    packaging { resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" } }
    // The TV face's Node (about 60 MB a CPU) compressed in the APK and unpacked at install: a third of the download.
    if (tvFace) packaging { jniLibs { useLegacyPackaging = true } }
    // isIncludeAndroidResources: Robolectric's tests (WidgetRenderTest) need the app's layouts and drawables.
    testOptions { unitTests.isReturnDefaultValues = true; unitTests.isIncludeAndroidResources = true }
    // The web editor, for editing a backup on the phone without the TV (OfflineEditorScreen.kt): the
    // same files the TV's helper serves (service/editor), copied in at build time.
    sourceSets["main"].assets.srcDir("build/generated/editorAssets")
    // The TV face's side in this app (src/tv: its updates through this app's updater), only with the TV face.
    if (tvFace) sourceSets["main"].java.srcDir("src/tv/java")
    if (forPlay) sourceSets["release"].manifest.srcFile(if (playTv) "src/playtv/AndroidManifest.xml" else "src/play/AndroidManifest.xml")
}

val copyEditor by tasks.registering(Copy::class) {
    from("../../service/editor")
    into("build/generated/editorAssets/editor")
}
tasks.named("preBuild") { dependsOn(copyEditor) }

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.10.1")
    // Google Play asked for a newer Fragment than the 1.0.0 an older library pulls in (Play services code scanner).
    implementation("androidx.fragment:fragment-ktx:1.8.6")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.navigation:navigation-compose:2.8.4")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Automatic weekly backups of each TV (work/BackupWorker.kt).
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    // Channel logos in the Play on TV list.
    implementation("io.coil-kt:coil-compose:2.7.0")
    // Dropbox sign-in in a Custom Tab (proto/Dropbox.kt), falling back to the browser.
    implementation("androidx.browser:browser:1.8.0")
    // QR codes: Google's code scanner (no camera permission; the scanning screen comes from Play services).
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    // The Google Play build: does Play have a newer version for this phone (update/PlayUpdate.kt)?
    implementation("com.google.android.play:app-update:2.1.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
    if (tvFace) implementation(project(":tv"))

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    // The widgets drawn as a launcher would draw them (WidgetRenderTest): RemoteViews applied to real views.
    testImplementation("org.robolectric:robolectric:4.15.1")
    testImplementation("androidx.test:core:1.6.1")
    testImplementation("androidx.work:work-testing:2.9.1")
    // Screens drawn on the JVM (ScreenShots test, Robolectric's native graphics), to check layouts without a phone.
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}

tasks.withType<Test> {
    // Where Robolectric fetches Android itself (Maven Central unless ROBOLECTRIC_REPO names a mirror).
    System.getenv("ROBOLECTRIC_REPO")?.let { systemProperty("robolectric.dependency.repo.url", it) }
    testLogging {
        events("passed", "skipped", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
        showStandardStreams = true
    }
}
