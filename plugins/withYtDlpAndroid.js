const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainApplication,
  withProjectBuildGradle,
} = require("expo/config-plugins");

const YTDLP_ANDROID_VERSION = "0.18.1";
const PACKAGE_NAME = "com.savano.mediabox";

function upsertGradleProperty(properties, key, value) {
  const existing = properties.find(
    (item) => item.type === "property" && item.key === key
  );
  if (existing) {
    existing.value = value;
    return properties;
  }
  return [...properties, { type: "property", key, value }];
}

function withOverridePathCheck(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = upsertGradleProperty(
      mod.modResults,
      "android.overridePathCheck",
      "true"
    );
    mod.modResults = upsertGradleProperty(
      mod.modResults,
      "expo.useLegacyPackaging",
      "true"
    );
    return mod;
  });
}

function withJitPackAndWindowsCmakeFix(config) {
  return withProjectBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;

    if (!contents.includes("https://jitpack.io")) {
      contents = contents.replace(
        /allprojects\s*\{\s*repositories\s*\{/,
        (match) => `${match}\n        maven { url 'https://jitpack.io' }`
      );
    }

    if (!contents.includes("C:/Temp/vcxx-")) {
      const cmakeFixSnippet = `
subprojects { sub ->
    sub.plugins.withId("com.android.library") {
        def androidExt = sub.extensions.findByName("android")
        if (androidExt != null && androidExt.externalNativeBuild?.cmake != null) {
            androidExt.externalNativeBuild.cmake.buildStagingDirectory = new File("C:/Temp/vcxx-\${sub.name}")
        }
    }
}
`;
      contents = `${contents.trimEnd()}\n${cmakeFixSnippet}`;
    }

    mod.modResults.contents = contents;
    return mod;
  });
}

function withYtDlpDependencies(config) {
  return withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;

    const libDep = `implementation 'io.github.junkfood02.youtubedl-android:library:${YTDLP_ANDROID_VERSION}'`;
    const ffmpegDep = `implementation 'io.github.junkfood02.youtubedl-android:ffmpeg:${YTDLP_ANDROID_VERSION}'`;

    if (!contents.includes("youtubedl-android:library")) {
      contents = contents.replace(
        /dependencies\s*\{/,
        (match) => `${match}\n    ${libDep}\n    ${ffmpegDep}`
      );
    }

    if (!contents.includes("useLegacyPackaging")) {
      contents = contents.replace(
        /android\s*\{/,
        (match) =>
          `${match}\n    externalNativeBuild {\n        cmake {\n            buildStagingDirectory = file("C:/Temp/vcxx-app")\n        }\n    }\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n    }`
      );
    }

    mod.modResults.contents = contents;
    return mod;
  });
}

function withShareIntentFilter(config) {
  return withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application || !Array.isArray(application.activity)) {
      return mod;
    }

    const mainActivity =
      application.activity.find(
        (act) =>
          act.$?.["android:name"] === ".MainActivity" ||
          act.$?.["android:name"]?.endsWith(".MainActivity")
      ) ?? application.activity[0];

    if (!mainActivity) {
      return mod;
    }

    mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];
    const hasSendFilter = mainActivity["intent-filter"].some((filter) =>
      filter.action?.some(
        (action) => action.$?.["android:name"] === "android.intent.action.SEND"
      )
    );

    if (!hasSendFilter) {
      mainActivity["intent-filter"].push({
        action: [{ $: { "android:name": "android.intent.action.SEND" } }],
        category: [
          { $: { "android:name": "android.intent.category.DEFAULT" } },
        ],
        data: [{ $: { "android:mimeType": "text/plain" } }],
      });
    }

    return mod;
  });
}

function withKotlinNativeFiles(config) {
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const projectRoot = mod.modRequest.projectRoot;
      const sourceDir = path.join(projectRoot, "native", "android");
      const targetDir = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        ...PACKAGE_NAME.split(".")
      );

      fs.mkdirSync(targetDir, { recursive: true });

      const files = [
        "MediaBoxYtDlpModule.kt",
        "MediaBoxYtDlpPackage.kt",
      ];

      for (const fileName of files) {
        const srcPath = path.join(sourceDir, fileName);
        const destPath = path.join(targetDir, fileName);
        if (fs.existsSync(srcPath)) {
          fs.copyFileSync(srcPath, destPath);
        }
      }

      return mod;
    },
  ]);
}

function withYtDlpPackageRegistration(config) {
  return withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents;

    if (!contents.includes("MediaBoxYtDlpPackage")) {
      if (mod.modResults.language === "kt") {
        contents = contents.replace(
          /PackageList\(this\)\.packages\.apply\s*\{/,
          (match) => `${match}\n            add(MediaBoxYtDlpPackage())`
        );
      } else {
        contents = contents.replace(
          /new PackageList\(this\)\.getPackages\(\);/,
          (match) =>
            `${match}\n      packages.add(new MediaBoxYtDlpPackage());`
        );
      }
    }

    mod.modResults.contents = contents;
    return mod;
  });
}

function withProguardRules(config) {
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const proguardPath = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro"
      );
      if (fs.existsSync(proguardPath)) {
        let contents = fs.readFileSync(proguardPath, "utf8");
        const marker = "-keep class org.apache.commons.**";
        if (!contents.includes(marker)) {
          const rules = [
            "",
            "# Media Box + youtubedl-android + Apache Commons Compress",
            "-keep class com.savano.mediabox.** { *; }",
            "-keep class com.yausername.** { *; }",
            "-keep class org.apache.commons.** { *; }",
            "-keep class org.tukaani.** { *; }",
            "-keep class com.fasterxml.jackson.** { *; }",
            "-dontwarn com.yausername.**",
            "-dontwarn org.apache.commons.**",
            "-dontwarn org.tukaani.**",
            "-dontwarn com.fasterxml.jackson.**",
            "",
          ].join("\n");
          contents = `${contents.trimEnd()}${rules}`;
          fs.writeFileSync(proguardPath, contents, "utf8");
        }
      }
      return mod;
    },
  ]);
}

function withMainActivityNewIntent(config) {
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const mainActivityPath = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        ...PACKAGE_NAME.split("."),
        "MainActivity.kt"
      );
      if (fs.existsSync(mainActivityPath)) {
        let contents = fs.readFileSync(mainActivityPath, "utf8");
        if (!contents.includes("import android.content.Intent")) {
          contents = contents.replace(
            "import android.os.Build",
            "import android.content.Intent\nimport android.os.Build"
          );
        }
        if (!contents.includes("override fun onNewIntent")) {
          contents = contents.replace(
            "override fun getMainComponentName()",
            "override fun onNewIntent(intent: Intent) {\n    super.onNewIntent(intent)\n    setIntent(intent)\n  }\n\n  override fun getMainComponentName()"
          );
        }
        fs.writeFileSync(mainActivityPath, contents, "utf8");
      }
      return mod;
    },
  ]);
}

function withYtDlpAndroid(config) {
  let nextConfig = config;
  nextConfig = withOverridePathCheck(nextConfig);
  nextConfig = withJitPackAndWindowsCmakeFix(nextConfig);
  nextConfig = withYtDlpDependencies(nextConfig);
  nextConfig = withShareIntentFilter(nextConfig);
  nextConfig = withKotlinNativeFiles(nextConfig);
  nextConfig = withYtDlpPackageRegistration(nextConfig);
  nextConfig = withProguardRules(nextConfig);
  nextConfig = withMainActivityNewIntent(nextConfig);
  return nextConfig;
}

module.exports = withYtDlpAndroid;
