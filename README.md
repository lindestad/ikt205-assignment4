# Assignment 4 Submission Notes

## Repo

[Repository Link: https://github.com/lindestad/ikt205-assignment4](https://github.com/lindestad/ikt205-assignment4)

## Requirement Status

### Testing Suite

- Unit test for note creation and navigation: Implemented with Jest and React Native Testing Library.
- Integration test for loader behavior while fetching a single note: Implemented.
- Auth guard test for protected content: Implemented.

### Production Readiness and Optimization

- `console.log`: There are no `console.log` calls in the app code.
- Camera background handling: Completed. A dedicated camera screen unmounts or pauses the preview when the screen loses focus.
- Pagination for 5 notes: Completed with Supabase `.range(...)`.
- `Load more`: Completed.

### Build and Documentation

- APK: A local Android APK can be generated from the React Native project.
- Build instructions: Documented in the React Native project README.

## Test Command

From `fastnotes-react-native/`:

```bash
npm test -- --runInBand
```

## Build From Source

From `fastnotes-react-native/`:

PowerShell:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot'
$env:ANDROID_HOME = 'C:\Users\<username>\AppData\Local\Android\Sdk'
npm install
npm run android
```

Bash:

```bash
export JAVA_HOME="/mnt/c/Program Files/Microsoft/jdk-17.0.18.8-hotspot"
export ANDROID_HOME="/mnt/c/Users/<username>/AppData/Local/Android/Sdk"
npm install
npm run android
```

If the emulator already has an older install signed with a different key, uninstall the app first:

PowerShell:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" uninstall com.anonymous.fastnotesreactnative
```

Bash:

```bash
"$ANDROID_HOME/platform-tools/adb" uninstall com.anonymous.fastnotesreactnative
```

## Run In Emulator

1. Start an Android emulator in Android Studio.
2. Run `npm run android`.
3. Start Metro with `npx expo start --dev-client`.
4. If the app does not open automatically, press `a` in the Metro terminal or open the app manually in the emulator.

To run the release .apk, simply install it on the emulator or a physical device and run it.
