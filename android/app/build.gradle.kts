plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

/* Paginile site-ului intră în aplicație, ca să pornească și fără internet. Imaginile mari și filmele rămân pe server. */
val site = layout.buildDirectory.dir("generated/site")
val copySite by tasks.registering(Sync::class) {
    into(site)
    into("site") {
        from("../../frontend") {
            into("frontend")
            exclude("assets/**")
        }
        from("../../frontend/assets") {
            into("frontend/assets")
            include("*.svg", "textura.png", "festival-film.webp", "festival-film-nibiru.webp", "nova-rift.webp", "orbit-stage.webp", "app/**", "macheta/img/master.webp", "macheta-bp/img/master.webp")
        }
        from("../../backend") {
            into("backend")
            exclude("functions/**", "teste/**", "firebase/**", "date/**")
        }
    }
}

android {
    namespace = "app.vibesync"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.vibesync"
        minSdk = 26
        targetSdk = 35
        versionCode = 13
        versionName = "2.2"
    }
    sourceSets["main"].assets.srcDir(site)
    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.gms:play-services-nearby:19.3.0")
    implementation("com.google.zxing:core:3.5.3")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}

/* Orice pas care citește fișierele aplicației așteaptă întâi copierea site-ului. */
tasks.matching { it.name.endsWith("Assets") || it.name.contains("lint", ignoreCase = true) }.configureEach { dependsOn(copySite) }
