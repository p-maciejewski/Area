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

COPY app/shared app/shared
COPY app/mobile app/mobile
WORKDIR /repo/app/mobile

# Generate the native Android project from app.json, then build a release APK.
# Only two ABIs: x86_64 for emulators, arm64-v8a for phones (halves the build time)
RUN npx expo prebuild --platform android --clean --no-install \
 && cd android \
 && ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=x86_64,arm64-v8a

CMD ["sh", "-c", "cp android/app/build/outputs/apk/release/app-release.apk /apk/client.apk && echo 'APK ready: /apk/client.apk'"]