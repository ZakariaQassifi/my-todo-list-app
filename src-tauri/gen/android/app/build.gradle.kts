import org.jetbrains.kotlin.gradle.tasks.KotlinCompile

plugins {
    id("tauri.android")
}

android {
    namespace = "com.example.myapp"
    compileSdk = 35

    defaultConfig {
        minSdk = 21
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }

    signingConfigs {
        release {
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
        }
    }
}

dependencies {
    implementation("com.tauri.app:tauri:${project.findProperty("TAURI_VERSION") ?: "2.0.0"}")

    implementation("com.tauri.app:dialog:${project.findProperty("TAURI_VERSION") ?: "2.0.0"}")
    implementation("com.tauri.app:shell:${project.findProperty("TAURI_VERSION") ?: "2.0.0"}")

    implementation("androidx.core:core-ktx:1.13.0")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.0")
    implementation("androidx.activity:activity-ktx:1.7.0")
    implementation("com.jakewharton.butterknife:butterknife:10.2.3")
    annotationProcessor("com.jakewharton.butterknife:butterknife-compiler:10.2.3")
}

tasks.named("compileKotlin") {
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.named("compileKotlinNativeDoLink") {
    nativeTarget.set("aarch64-linux-android")
}

rust {
    rootDirRel = "../../../../"
}