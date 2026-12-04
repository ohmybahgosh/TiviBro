pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "TiviBro"
include(":app")
// The TV face (android/tv), only when it's turned on: TB_TV=1 or -PtvFace=1.  Off, the build is the phone app alone.
val tvFace = System.getenv("TB_TV") == "1" || providers.gradleProperty("tvFace").orNull == "1"
if (tvFace) include(":tv")
