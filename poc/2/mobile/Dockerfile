# Builds the Android APK of the Ionic app, then copies it to the shared "apk" volume
FROM eclipse-temurin:21-jdk

# Node.js, copied from the official image
COPY --from=node:22-bookworm /usr/local/bin/node /usr/local/bin/node
COPY --from=node:22-bookworm /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Android SDK command-line tools; Gradle downloads the other SDK packages it needs
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip git && rm -rf /var/lib/apt/lists/* \
 && mkdir -p $ANDROID_HOME/cmdline-tools \
 && curl -fsSL https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip -o /tmp/tools.zip \
 && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
 && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
 && rm /tmp/tools.zip \
 && yes | sdkmanager --licenses > /dev/null \
 && sdkmanager "platform-tools"

ENV CI=1 NG_CLI_ANALYTICS=false
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Build the web assets, copy them into the Android project, then build a debug APK
RUN npx ng build \
 && npx cap sync android \
 && chmod +x android/gradlew \
 && cd android && ./gradlew assembleDebug --no-daemon

CMD ["sh", "-c", "cp android/app/build/outputs/apk/debug/app-debug.apk /apk/client.apk && echo 'APK ready: /apk/client.apk'"]
