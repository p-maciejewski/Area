# Builds the Android APK of the Expo app, then copies it to the shared "apk" volume
FROM eclipse-temurin:17-jdk

# Node.js, copied from the official image (same major version as the web build)
COPY --from=node:24-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:24-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Android SDK command-line tools; Gradle downloads the platforms and build tools it needs
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip git \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -o /tmp/tools.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip \
 && yes | sdkmanager --licenses > /dev/null \
 && sdkmanager "platform-tools"

ENV CI=1 EXPO_NO_TELEMETRY=1
WORKDIR /repo

# Install the mobile workspace dependencies (layer cached while package files do not change)
COPY package.json package-lock.json ./
COPY app/web/package.json app/web/
COPY app/mobile/package.json app/mobile/
COPY app/shared/package.json app/shared/
RUN npm ci --workspace app/mobile --include-workspace-root=false

# arm64-v8a for phones, x86_64 for emulators. Build only one to save time:
# docker compose build --build-arg ANDROID_ABIS=arm64-v8a mobile
ARG ANDROID_ABIS=x86_64,arm64-v8a

# Everything but our screens first, with an empty screen in their place: this slow layer
# is only rebuilt when the packages, app.json or the assets change.
# Four cores at most: one C++ compiler per core can fill the memory of WSL2.
COPY app/mobile/app.json app/mobile/
COPY app/mobile/assets app/mobile/assets
WORKDIR /repo/app/mobile
RUN --mount=type=cache,target=/root/.gradle \
    mkdir -p src/app && echo 'export default () => null;' > src/app/index.js \
 && npx expo prebuild --platform android --clean --no-install \
 && cd android \
 && taskset -c 0-3 ./gradlew assembleRelease --no-daemon --max-workers=2 \
      -PreactNativeArchitectures=$ANDROID_ABIS \
 && rm -rf ../src

# Then our sources: only the JavaScript is bundled again.
# --rerun because Gradle does not see the changes made in app/shared
COPY app/shared /repo/app/shared
COPY app/mobile /repo/app/mobile
RUN --mount=type=cache,target=/root/.gradle \
    cd android \
 && taskset -c 0-3 ./gradlew :app:createBundleReleaseJsAndAssets --rerun assembleRelease \
      --no-daemon --max-workers=2 -PreactNativeArchitectures=$ANDROID_ABIS

CMD ["sh", "-c", "cp android/app/build/outputs/apk/release/app-release.apk /apk/client.apk && echo 'APK ready: /apk/client.apk'"]
