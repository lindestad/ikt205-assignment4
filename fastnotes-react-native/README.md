# FastNotes (React Native)

React Native solution for Assignment 4: testing, production readiness, and distribution. The app
continues the Assignment 3 project with Supabase Auth, shared notes, image upload to Supabase
Storage, local notifications, pagination, and a dedicated camera screen.

## Prerequisites

- Node.js LTS
- Java 17
- Android Studio with Android SDK and an emulator
- A Supabase project

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example` and fill in:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

3. Open the Supabase SQL Editor and run `supabase/setup.sql`.
4. Open `Authentication -> Email Templates -> Confirm signup` in the Supabase Dashboard and paste
   the contents of `supabase/email-confirmation-template.html`.
5. Make sure the Android SDK path is configured locally. If Gradle cannot find the SDK, create
   `android/local.properties` with:

```properties
sdk.dir=C:\\Users\\<username>\\AppData\\Local\\Android\\Sdk
```

6. Build and install the development build on an emulator or device:

```bash
npm run android
```

7. Start Metro for the development client:

```bash
npx expo start --dev-client
```

This project runs as an Expo development build, not in Expo Go. That is the simplest way to test
local notifications and other native Android features during development.

## Testing

Run the tests with:

```bash
npm test
```

The test suite covers:

- creation of a valid note and navigation back
- loader behavior while fetching a single note
- auth guard behavior when the user is not signed in
- loading the next page when `Load more` is pressed

## Data Model

The app expects a `public.notes` table with:

- `title`
- `content`
- `author_id`
- `author_email`
- `image_url`
- `image_path`
- `created_at`
- `updated_at`

In addition, `supabase/setup.sql` creates a public storage bucket named `note-images`.

## What The App Does

- Sign up with email and password
- Sign in and sign out
- Persist the session securely with `expo-secure-store`
- Show notes for signed-in users with pagination in batches of 5
- Provide a `Load more` button to fetch the next 5 notes
- Create, update, and delete notes
- Let the user take a photo in a dedicated camera screen or pick one from the gallery
- Unmount or pause the camera preview when the camera screen loses focus
- Validate that images are JPG, PNG, or WebP and under 15 MB before upload
- Upload images to Supabase Storage with unique filenames per user
- Show image previews and loading states during upload
- Display images in the notes list and detail view without stretching
- Send a local notification with the note title when a new note is saved
- Show success and error feedback for user actions

## Assignment 4 Checklist

- Test suite with Jest and React Native Testing Library
- No `console.log` statements in the app code
- Pagination with 5 notes per Supabase fetch
- `Load more` flow for the next page
- Camera that does not keep running in the background when the screen loses focus

## Build Instructions

Before building for Android, Java 17 and the Android SDK must be available through environment
variables.

PowerShell:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot'
$env:ANDROID_HOME = 'C:\Users\<username>\AppData\Local\Android\Sdk'
```

Bash:

```bash
export JAVA_HOME="/mnt/c/Program Files/Microsoft/jdk-17.0.18.8-hotspot"
export ANDROID_HOME="/mnt/c/Users/<username>/AppData/Local/Android/Sdk"
```

How to find those values:

1. `JAVA_HOME`: Find the folder where JDK 17 is installed. On Windows it is often under
   `C:\Program Files\Microsoft\` or `C:\Program Files\Java\`.
2. `ANDROID_HOME`: Open Android Studio and go to `Settings -> Android SDK`. Use the path shown at
   the top as the SDK Location.
3. In PowerShell, you can also inspect Java installs with `Get-ChildItem 'C:\Program Files\Microsoft'`
   or `Get-ChildItem 'C:\Program Files\Java'`.
4. In bash, you can inspect the same locations with `ls "/mnt/c/Program Files/Microsoft"` and
   `ls "/mnt/c/Program Files/Java"`.

For a local Android build from source:

```bash
npm install
npm run android
```

## Run In Emulator

1. Start an Android emulator in Android Studio.
2. From the project folder, run the first native build:

```bash
npm run android
```

3. When the app is installed on the emulator, start Metro for the development client:

```bash
npx expo start --dev-client
```

4. If Metro does not connect automatically, press `a` in the Metro terminal or open the app
   manually in the emulator.
5. After changes to native dependencies or `app.json`, run `npm run android` again so the Android
   project is regenerated with the updated config.
6. The debug build uses Android's standard debug keystore. If you still get a `debug.keystore`
   error, check that the file exists at `C:\Users\<username>\.android\debug.keystore`.
7. If it is missing, open Android Studio once and start an emulator, or generate it manually with
   `keytool`.

For a standalone APK build, use the release variant instead of the debug development build:

PowerShell:

```powershell
cd android
.\gradlew.bat assembleRelease
```

Bash:

```bash
cd android
./gradlew assembleRelease
```

If you build locally on Windows, make sure the Android SDK is also configured in
`android/local.properties`.
