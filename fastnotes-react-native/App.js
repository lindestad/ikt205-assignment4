import 'react-native-url-polyfill/auto';

import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { File } from 'expo-file-system';
import { NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const STORAGE_BUCKET = 'note-images';
const NOTES_PAGE_SIZE = 5;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const IMAGE_MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const SUPPORTED_IMAGE_EXTENSIONS = new Set(Object.keys(IMAGE_MIME_BY_EXTENSION));
const SUPPORTED_IMAGE_MIME_TYPES = new Set(Object.values(IMAGE_MIME_BY_EXTENSION));

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const secureStoreAdapter = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: secureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

const Stack = createNativeStackNavigator();

function formatTimestamp(value) {
  if (!value) {
    return 'Ukjent tidspunkt';
  }

  return new Intl.DateTimeFormat('nb-NO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatBytes(bytes) {
  if (!bytes) {
    return 'Ukjent størrelse';
  }

  const megabytes = bytes / (1024 * 1024);
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

function getFileExtension(value = '') {
  const extension = value.split('.').pop();
  return extension ? extension.toLowerCase() : '';
}

function sanitizeFilename(value = 'image') {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').toLowerCase();
}

function normalizeImageAsset(asset) {
  if (!asset?.uri) {
    return { error: 'Klarte ikke lese bildet. Prøv igjen.' };
  }

  const file = new File(asset.uri);
  const fileName = asset.fileName || file.name || 'note-image';
  const extensionFromName = getFileExtension(fileName);
  const extensionFromFile = file.extension ? file.extension.replace('.', '').toLowerCase() : '';
  const extension = extensionFromName || extensionFromFile;
  const mimeType = asset.mimeType || IMAGE_MIME_BY_EXTENSION[extension];
  const normalizedExtension = extension === 'jpeg' ? 'jpg' : extension;
  const fileSize = asset.fileSize ?? file.size ?? 0;

  if (!fileSize) {
    return { error: 'Klarte ikke lese filstørrelsen. Velg et annet bilde.' };
  }

  if (fileSize > MAX_IMAGE_BYTES) {
    return {
      error: `Bildet er for stort. Maks størrelse er 15 MB, men bildet er ${formatBytes(fileSize)}.`,
    };
  }

  if (
    !SUPPORTED_IMAGE_EXTENSIONS.has(normalizedExtension) ||
    !SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)
  ) {
    return { error: 'Kun JPG, PNG eller WebP er tillatt.' };
  }

  return {
    kind: 'local',
    uri: asset.uri,
    fileName,
    fileSize,
    mimeType,
    extension: normalizedExtension,
    width: asset.width || 0,
    height: asset.height || 0,
    aspectRatio: asset.width && asset.height ? asset.width / asset.height : 4 / 3,
  };
}

function FeedbackBanner({ tone = 'success', message }) {
  if (!message) {
    return null;
  }

  return (
    <View style={[styles.banner, tone === 'error' ? styles.bannerError : styles.bannerSuccess]}>
      <Text style={styles.bannerText}>{message}</Text>
    </View>
  );
}

function LoadingScreen({ label }) {
  return (
    <View style={styles.loadingScreen}>
      <ActivityIndicator size="large" color="#7d5c3f" testID="loading-indicator" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

function NoteImage({ uri, variant = 'card', aspectRatio = 4 / 3 }) {
  if (!uri) {
    return null;
  }

  return (
    <Image
      source={{ uri }}
      style={[
        styles.noteImage,
        variant === 'detail' ? styles.noteImageDetail : styles.noteImageCard,
        variant === 'preview' ? styles.noteImagePreview : null,
        variant === 'preview' ? { aspectRatio } : null,
      ]}
      resizeMode={variant === 'detail' || variant === 'preview' ? 'contain' : 'cover'}
    />
  );
}

function ConfigurationScreen() {
  return (
    <View style={styles.screen}>
      <View style={styles.configCard}>
        <Text style={styles.configTitle}>Supabase mangler</Text>
        <Text style={styles.configText}>
          Legg inn `EXPO_PUBLIC_SUPABASE_URL` og `EXPO_PUBLIC_SUPABASE_ANON_KEY` i en `.env`-fil i
          prosjektmappen.
        </Text>
        <Text style={styles.configText}>
          Kjør deretter SQL-filen i `supabase/setup.sql`, og lim inn e-postmalen fra
          `supabase/email-confirmation-template.html` i Supabase Dashboard.
        </Text>
        <View style={styles.configCodeBlock}>
          <Text style={styles.configCode}>EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co</Text>
          <Text style={styles.configCode}>EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key</Text>
        </View>
      </View>
    </View>
  );
}

function AuthScreen({ busy, errorMessage, infoMessage, onSubmit }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      setLocalError('E-post og passord må fylles ut.');
      return;
    }

    setLocalError('');
    await onSubmit({
      mode,
      email: trimmedEmail,
      password: trimmedPassword,
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
    >
      <ScrollView contentContainerStyle={styles.authContent} keyboardShouldPersistTaps="handled">
        <View style={styles.authHero}>
          <Text style={styles.eyebrow}>Assignment 3</Text>
          <Text style={styles.authTitle}>Cloud Notes</Text>
          <Text style={styles.authSubtitle}>
            Logg inn for å se og dele jobbnotater med bilder og varsler.
          </Text>
        </View>

        <View style={styles.modeSwitcher}>
          <Pressable
            style={[styles.modeButton, mode === 'login' && styles.modeButtonActive]}
            onPress={() => setMode('login')}
          >
            <Text style={[styles.modeButtonText, mode === 'login' && styles.modeButtonTextActive]}>
              Logg inn
            </Text>
          </Pressable>
          <Pressable
            style={[styles.modeButton, mode === 'signup' && styles.modeButtonActive]}
            onPress={() => setMode('signup')}
          >
            <Text style={[styles.modeButtonText, mode === 'signup' && styles.modeButtonTextActive]}>
              Opprett konto
            </Text>
          </Pressable>
        </View>

        <FeedbackBanner tone="error" message={localError || errorMessage} />
        <FeedbackBanner tone="success" message={infoMessage} />

        <View style={styles.formCard}>
          <Text style={styles.label}>E-post</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="navn@firma.no"
            placeholderTextColor="#8b857e"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={styles.label}>Passord</Text>
          <TextInput
            style={styles.input}
            secureTextEntry
            placeholder="Minst ett passord"
            placeholderTextColor="#8b857e"
            value={password}
            onChangeText={setPassword}
          />

          <Pressable
            style={[styles.primaryButton, busy && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={busy}
          >
            <Text style={styles.primaryButtonText}>
              {busy ? 'Jobber...' : mode === 'login' ? 'Logg inn' : 'Opprett konto'}
            </Text>
          </Pressable>

          <Text style={styles.formHint}>
            Ved registrering kan Supabase kreve e-postbekreftelse før brukeren får logget inn.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function NotesScreen({
  navigation,
  notes,
  loading,
  refreshing,
  loadingMore,
  hasMore,
  notice,
  errorMessage,
  notificationStatus,
  onRefresh,
  onLoadMore,
}) {
  return (
    <View style={styles.screen}>
      <FlatList
        data={notes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={notes.length === 0 ? styles.emptyList : styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderItem={({ item }) => (
          <Pressable
            style={styles.noteCard}
            onPress={() => navigation.navigate('NoteDetail', { noteId: item.id })}
          >
            <Text style={styles.noteTitle}>{item.title}</Text>
            <Text style={styles.noteMeta}>Av {item.author_email}</Text>
            {item.image_url ? <NoteImage uri={item.image_url} variant="card" /> : null}
            <Text style={styles.notePreview} numberOfLines={2}>
              {item.content}
            </Text>
            <Text style={styles.noteTimestamp}>Sist endret {formatTimestamp(item.updated_at)}</Text>
          </Pressable>
        )}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {notificationStatus === 'denied' ? (
              <View style={styles.infoPill}>
                <Text style={styles.infoPillText}>
                  Varsler er avslått på denne enheten. Nye notater lagres fortsatt som normalt.
                </Text>
              </View>
            ) : null}
            <FeedbackBanner tone="success" message={notice} />
            <FeedbackBanner tone="error" message={errorMessage} />
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <LoadingScreen label="Henter notater..." />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Ingen jobbnotater enda</Text>
              <Text style={styles.emptyText}>
                Trykk på knappen nederst til høyre for å opprette det første notatet.
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          notes.length > 0 ? (
            <View style={styles.listFooter}>
              {hasMore ? (
                <Pressable
                  style={[styles.ghostButton, loadingMore && styles.buttonDisabled]}
                  onPress={onLoadMore}
                  disabled={loadingMore}
                  accessibilityRole="button"
                  accessibilityLabel="Last mer notater"
                >
                  <Text style={styles.ghostButtonText}>
                    {loadingMore ? 'Laster flere...' : 'Last mer'}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.listFooterText}>Alle notatene er lastet inn.</Text>
              )}
            </View>
          ) : null
        }
      />

      <Pressable
        style={styles.fab}
        onPress={() => navigation.navigate('NoteEditor')}
        accessibilityRole="button"
        accessibilityLabel="Opprett nytt notat"
      >
        <Text style={styles.fabText}>+</Text>
      </Pressable>
    </View>
  );
}

export function NoteDetailScreen({
  navigation,
  route,
  notes,
  busy,
  errorMessage,
  onDelete,
  loadNote,
}) {
  const previewNote = notes.find((item) => item.id === route.params.noteId);
  const [note, setNote] = useState(previewNote ?? null);
  const [loadingNote, setLoadingNote] = useState(!previewNote);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let active = true;

    async function hydrateNote() {
      if (!loadNote) {
        setNote(previewNote ?? null);
        setLoadingNote(false);
        setDetailError('');
        return;
      }

      if (!previewNote) {
        setLoadingNote(true);
      }

      setDetailError('');

      try {
        const nextNote = await loadNote(route.params.noteId);

        if (!active) {
          return;
        }

        setNote(nextNote ?? null);
      } catch (error) {
        if (!active) {
          return;
        }

        setDetailError(error.message);
      } finally {
        if (active) {
          setLoadingNote(false);
        }
      }
    }

    hydrateNote();

    return () => {
      active = false;
    };
  }, [loadNote, previewNote, route.params.noteId]);

  useEffect(() => {
    setNote(previewNote ?? null);
  }, [previewNote]);

  if (loadingNote && !note) {
    return <LoadingScreen label="Henter notat..." />;
  }

  if (!note) {
    return (
      <View style={styles.screen}>
        <View style={styles.emptyState}>
          <FeedbackBanner tone="error" message={detailError || errorMessage} />
          <Text style={styles.emptyTitle}>Notatet finnes ikke</Text>
          <Text style={styles.emptyText}>Det kan ha blitt slettet av en annen bruker.</Text>
        </View>
      </View>
    );
  }

  function handleDelete() {
    Alert.alert('Slette notat?', 'Denne handlingen kan ikke angres.', [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Slett',
        style: 'destructive',
        onPress: async () => {
          const deleted = await onDelete(note.id);
          if (deleted) {
            navigation.goBack();
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.detailContentWrapper}>
      <FeedbackBanner tone="error" message={detailError || errorMessage} />
      <Text style={styles.detailTitle}>{note.title}</Text>
      <Text style={styles.detailMeta}>Opprettet av {note.author_email}</Text>
      <Text style={styles.detailMeta}>Sist endret {formatTimestamp(note.updated_at)}</Text>
      {note.image_url ? <NoteImage uri={note.image_url} variant="detail" /> : null}
      <Text style={styles.detailBody}>{note.content}</Text>

      <View style={styles.detailActions}>
        <Pressable
          style={[styles.primaryButton, busy && styles.buttonDisabled]}
          onPress={() => navigation.navigate('NoteEditor', { noteId: note.id })}
          disabled={busy}
        >
          <Text style={styles.primaryButtonText}>Rediger</Text>
        </Pressable>
        <Pressable
          style={[styles.secondaryButton, busy && styles.buttonDisabled]}
          onPress={handleDelete}
          disabled={busy}
        >
          <Text style={styles.secondaryButtonText}>Slett</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

export function NoteEditorScreen({
  navigation,
  route,
  notes,
  busy,
  busyLabel,
  errorMessage,
  onSave,
  onOpenCamera,
  cameraDraftImage,
  clearCameraDraft,
}) {
  const note = notes.find((item) => item.id === route.params?.noteId);
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [draftImage, setDraftImage] = useState(
    note?.image_url
      ? {
          kind: 'remote',
          uri: note.image_url,
          path: note.image_path,
          aspectRatio: 4 / 3,
        }
      : null
  );
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setTitle(note?.title ?? '');
    setContent(note?.content ?? '');
    setDraftImage(
      note?.image_url
        ? {
            kind: 'remote',
            uri: note.image_url,
            path: note.image_path,
            aspectRatio: 4 / 3,
          }
        : null
    );
    setLocalError('');
  }, [note?.id, note?.title, note?.content, note?.image_url, note?.image_path]);

  useEffect(() => {
    if (!cameraDraftImage) {
      return;
    }

    setDraftImage(cameraDraftImage);
    setLocalError('');
    clearCameraDraft?.();
  }, [cameraDraftImage, clearCameraDraft]);

  async function chooseFromLibrary() {
    setLocalError('');

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setLocalError('Du må gi tilgang til bildegalleriet for å velge et bilde.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        selectionLimit: 1,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const normalizedImage = normalizeImageAsset(result.assets[0]);
      if (normalizedImage.error) {
        setLocalError(normalizedImage.error);
        return;
      }

      setDraftImage(normalizedImage);
    } catch (_error) {
      setLocalError('Klarte ikke lese bildet. Prøv et annet bilde eller filformat.');
    }
  }

  async function takePhoto() {
    setLocalError('');

    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setLocalError('Du må gi kameratilgang for å ta et bilde.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 1,
        cameraType: ImagePicker.CameraType.back,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const normalizedImage = normalizeImageAsset(result.assets[0]);
      if (normalizedImage.error) {
        setLocalError(normalizedImage.error);
        return;
      }

      setDraftImage(normalizedImage);
    } catch (_error) {
      setLocalError('Klarte ikke ta bildet. Prøv igjen.');
    }
  }

  async function handleSave() {
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle || !trimmedContent) {
      setLocalError('Tittel og notattekst må fylles ut.');
      return;
    }

    setLocalError('');

    const result = await onSave({
      noteId: note?.id,
      title: trimmedTitle,
      content: trimmedContent,
      draftImage,
    });

    if (result) {
      navigation.goBack();
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
    >
      <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
        <FeedbackBanner tone="error" message={localError || errorMessage} />

        <Text style={styles.label}>Tittel</Text>
        <TextInput
          style={styles.input}
          placeholder="Skriv en tydelig tittel"
          placeholderTextColor="#8b857e"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Notat</Text>
        <TextInput
          style={styles.textArea}
          placeholder="Skriv hva teamet trenger å vite"
          placeholderTextColor="#8b857e"
          value={content}
          onChangeText={setContent}
          multiline
          textAlignVertical="top"
        />

        <View style={styles.imageSection}>
          <Text style={styles.label}>Bilde</Text>
          <View style={styles.imageActionsRow}>
            <Pressable
              style={[styles.ghostButton, busy && styles.buttonDisabled]}
              onPress={onOpenCamera || takePhoto}
              disabled={busy}
            >
              <Text style={styles.ghostButtonText}>Ta bilde</Text>
            </Pressable>
            <Pressable
              style={[styles.ghostButton, busy && styles.buttonDisabled]}
              onPress={chooseFromLibrary}
              disabled={busy}
            >
              <Text style={styles.ghostButtonText}>Velg fra galleri</Text>
            </Pressable>
          </View>

          {draftImage ? (
            <View style={styles.imagePreviewCard}>
              <NoteImage
                uri={draftImage.uri}
                variant="preview"
                aspectRatio={draftImage.aspectRatio || 4 / 3}
              />
              <View style={styles.imagePreviewMeta}>
                <Text style={styles.imagePreviewTitle}>
                  {draftImage.kind === 'local' ? 'Klar for opplasting' : 'Eksisterende bilde'}
                </Text>
                <Text style={styles.imagePreviewText}>
                  {draftImage.kind === 'local'
                    ? `${draftImage.extension.toUpperCase()} · ${formatBytes(draftImage.fileSize)}`
                    : 'Bildet blir beholdt til du velger et nytt eller fjerner det.'}
                </Text>
              </View>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonDisabled]}
                onPress={() => setDraftImage(null)}
                disabled={busy}
              >
                <Text style={styles.secondaryButtonText}>Fjern bilde</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderTitle}>Ingen bilde valgt</Text>
              <Text style={styles.imagePlaceholderText}>
                Velg et JPG-, PNG- eller WebP-bilde under 15 MB.
              </Text>
            </View>
          )}
        </View>

        {busy ? (
          <View style={styles.uploadStatusCard}>
            <ActivityIndicator size="small" color="#7d5c3f" />
            <Text style={styles.uploadStatusText}>{busyLabel || 'Lagrer notat...'}</Text>
          </View>
        ) : null}

        <Pressable
          style={[styles.primaryButton, busy && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={busy}
        >
          <Text style={styles.primaryButtonText}>
            {busy ? busyLabel || 'Lagrer...' : note ? 'Oppdater notat' : 'Lagre notat'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function NoteCameraScreen({ navigation, onCapture }) {
  const cameraRef = useRef(null);
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    if (isFocused && !permission) {
      requestPermission();
    }
  }, [isFocused, permission, requestPermission]);

  async function handleCapture() {
    if (!cameraRef.current) {
      setCameraError('Kameraet er ikke klart ennå. Prøv igjen.');
      return;
    }

    setCameraBusy(true);
    setCameraError('');

    try {
      const result = await cameraRef.current.takePictureAsync({
        quality: 1,
      });
      const normalizedImage = normalizeImageAsset(result);

      if (normalizedImage.error) {
        setCameraError(normalizedImage.error);
        return;
      }

      onCapture?.(normalizedImage);
      navigation.goBack();
    } catch (_error) {
      setCameraError('Klarte ikke ta bildet. Prøv igjen.');
    } finally {
      setCameraBusy(false);
    }
  }

  if (!permission) {
    return <LoadingScreen label="Starter kamera..." />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.screen}>
        <View style={styles.cameraPermissionCard}>
          <Text style={styles.emptyTitle}>Kameratilgang kreves</Text>
          <Text style={styles.emptyText}>
            Gi tilgang for å ta bilde direkte i appen. Kameraet avmonteres automatisk når du går
            bort fra skjermen.
          </Text>
          <Pressable style={styles.primaryButton} onPress={requestPermission}>
            <Text style={styles.primaryButtonText}>Gi kameratilgang</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.cameraScreen}>
      <View style={styles.cameraViewport}>
        {isFocused ? (
          <CameraView ref={cameraRef} style={styles.cameraPreview} facing="back" />
        ) : (
          <View style={styles.cameraPausedState}>
            <Text style={styles.cameraPausedText}>Kamera pause</Text>
          </View>
        )}
      </View>

      <View style={styles.cameraControls}>
        <FeedbackBanner tone="error" message={cameraError} />
        <View style={styles.cameraActionsRow}>
          <Pressable
            style={[styles.secondaryButton, styles.cameraActionButton, cameraBusy && styles.buttonDisabled]}
            onPress={() => navigation.goBack()}
            disabled={cameraBusy}
          >
            <Text style={styles.secondaryButtonText}>Avbryt</Text>
          </Pressable>
          <Pressable
            style={[styles.primaryButton, styles.cameraActionButton, cameraBusy && styles.buttonDisabled]}
            onPress={handleCapture}
            disabled={cameraBusy}
          >
            <Text style={styles.primaryButtonText}>
              {cameraBusy ? 'Tar bilde...' : 'Ta bilde'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function AppShell({
  session,
  notes,
  authBusy,
  notesLoading,
  refreshing,
  loadingMore,
  hasMoreNotes,
  mutationBusy,
  mutationLabel,
  notificationStatus,
  authError,
  authInfo,
  notesError,
  notesNotice,
  capturedImage,
  onAuthSubmit,
  onLogout,
  onRefresh,
  onLoadMore,
  onDeleteNote,
  onSaveNote,
  onLoadNote,
  onOpenCamera,
  onCaptureFromCamera,
  clearCameraDraft,
  configured = isSupabaseConfigured,
}) {
  return (
    <NavigationContainer>
      <StatusBar style="dark" />
      {!configured ? (
        <Stack.Navigator screenOptions={{ headerTitleStyle: styles.headerTitle }}>
          <Stack.Screen
            name="Configuration"
            component={ConfigurationScreen}
            options={{ title: 'Konfigurasjon' }}
          />
        </Stack.Navigator>
      ) : !session ? (
        <Stack.Navigator screenOptions={{ headerTitleStyle: styles.headerTitle }}>
          <Stack.Screen name="Auth" options={{ title: 'Cloud Notes' }}>
            {() => (
              <AuthScreen
                busy={authBusy}
                errorMessage={authError}
                infoMessage={authInfo}
                onSubmit={onAuthSubmit}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      ) : (
        <Stack.Navigator screenOptions={{ headerTitleStyle: styles.headerTitle }}>
          <Stack.Screen
            name="Notes"
            options={{
              title: 'Jobb Notater',
              headerRight: () => (
                <Pressable onPress={onLogout} style={styles.headerAction}>
                  <Text style={styles.headerActionText}>Logg ut</Text>
                </Pressable>
              ),
            }}
          >
            {(screenProps) => (
              <NotesScreen
                {...screenProps}
                notes={notes}
                loading={notesLoading}
                refreshing={refreshing}
                loadingMore={loadingMore}
                hasMore={hasMoreNotes}
                notice={notesNotice}
                errorMessage={notesError}
                notificationStatus={notificationStatus}
                onRefresh={onRefresh}
                onLoadMore={onLoadMore}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="NoteDetail" options={{ title: 'Notatdetaljer' }}>
            {(screenProps) => (
              <NoteDetailScreen
                {...screenProps}
                notes={notes}
                busy={mutationBusy}
                errorMessage={notesError}
                onDelete={onDeleteNote}
                loadNote={onLoadNote}
              />
            )}
          </Stack.Screen>
          <Stack.Screen
            name="NoteEditor"
            options={({ route }) => ({
              title: route.params?.noteId ? 'Rediger notat' : 'Nytt notat',
            })}
          >
            {(screenProps) => (
              <NoteEditorScreen
                {...screenProps}
                notes={notes}
                busy={mutationBusy}
                busyLabel={mutationLabel}
                errorMessage={notesError}
                onSave={onSaveNote}
                onOpenCamera={onOpenCamera ? () => onOpenCamera(screenProps.navigation) : undefined}
                cameraDraftImage={capturedImage}
                clearCameraDraft={clearCameraDraft}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="NoteCamera" options={{ title: 'Ta bilde' }}>
            {(screenProps) => <NoteCameraScreen {...screenProps} onCapture={onCaptureFromCamera} />}
          </Stack.Screen>
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState(null);
  const [notes, setNotes] = useState([]);
  const [authBusy, setAuthBusy] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreNotes, setHasMoreNotes] = useState(false);
  const [nextNotePage, setNextNotePage] = useState(0);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [mutationLabel, setMutationLabel] = useState('');
  const [notificationStatus, setNotificationStatus] = useState('unknown');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [notesError, setNotesError] = useState('');
  const [notesNotice, setNotesNotice] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const notesRef = useRef([]);
  const nextNotePageRef = useRef(0);
  const paginatedFetchBusyRef = useRef(false);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    nextNotePageRef.current = nextNotePage;
  }, [nextNotePage]);

  useEffect(() => {
    if (!supabase) {
      setBooting(false);
      return undefined;
    }

    let active = true;

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) {
        return;
      }

      if (error) {
        setAuthError(error.message);
      } else {
        setSession(data.session);
      }

      setBooting(false);
    }

    loadSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) {
        return;
      }

      setSession(nextSession);
      setAuthError('');
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setNotes([]);
      setNotesLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
      setHasMoreNotes(false);
      setNextNotePage(0);
      setCapturedImage(null);
      setNotificationStatus('unknown');
      notesRef.current = [];
      nextNotePageRef.current = 0;
      paginatedFetchBusyRef.current = false;
      return;
    }

    fetchNotesPage({ reset: true, showSpinner: true });
    registerNotifications();
  }, [session?.user?.id]);

  async function registerNotifications() {
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('notes', {
          name: 'Nye notater',
          importance: Notifications.AndroidImportance.HIGH,
        });
      }

      const existingPermission = await Notifications.getPermissionsAsync();
      let finalStatus = existingPermission.status;

      if (finalStatus !== 'granted') {
        const requestedPermission = await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
        finalStatus = requestedPermission.status;
      }

      setNotificationStatus(finalStatus);
    } catch (_error) {
      setNotificationStatus('denied');
    }
  }

  async function fetchNotesPage({ reset = false, showSpinner = false } = {}) {
    if (!supabase || !session) {
      return;
    }

    if (paginatedFetchBusyRef.current) {
      return;
    }

    if (!reset && !hasMoreNotes && notesRef.current.length > 0) {
      return;
    }

    paginatedFetchBusyRef.current = true;

    const pageIndex = reset ? 0 : nextNotePageRef.current;
    const from = pageIndex * NOTES_PAGE_SIZE;
    const to = from + NOTES_PAGE_SIZE - 1;

    if (reset && showSpinner) {
      setNotesLoading(true);
    } else if (reset) {
      setRefreshing(true);
    } else {
      setLoadingMore(true);
    }

    setNotesError('');

    try {
      const { data, error, count } = await supabase
        .from('notes')
        .select('*', { count: 'exact' })
        .order('updated_at', { ascending: false })
        .range(from, to);

      if (error) {
        setNotesError(error.message);
      } else {
        const incomingNotes = data ?? [];
        const mergedNotes = reset
          ? incomingNotes
          : [
              ...notesRef.current,
              ...incomingNotes.filter(
                (incomingNote) =>
                  !notesRef.current.some((existingNote) => existingNote.id === incomingNote.id)
              ),
            ];

        notesRef.current = mergedNotes;
        nextNotePageRef.current = pageIndex + 1;
        setNotes(mergedNotes);
        setNextNotePage(pageIndex + 1);
        setHasMoreNotes(
          typeof count === 'number'
            ? mergedNotes.length < count
            : incomingNotes.length === NOTES_PAGE_SIZE
        );
      }
    } catch (error) {
      setNotesError(error.message || 'Klarte ikke hente notater.');
    } finally {
      setNotesLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
      paginatedFetchBusyRef.current = false;
    }
  }

  async function fetchNoteById(noteId) {
    if (!supabase || !session) {
      return null;
    }

    const { data, error } = await supabase.from('notes').select('*').eq('id', noteId).single();

    if (error) {
      throw error;
    }

    setNotes((currentNotes) => {
      const nextNotes = currentNotes.some((currentNote) => currentNote.id === data.id)
        ? currentNotes.map((currentNote) => (currentNote.id === data.id ? data : currentNote))
        : currentNotes;

      notesRef.current = nextNotes;
      return nextNotes;
    });

    return data;
  }

  async function handleAuthSubmit({ mode, email, password }) {
    if (!supabase) {
      return;
    }

    setAuthBusy(true);
    setAuthError('');
    setAuthInfo('');

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) {
          throw error;
        }

        if (data.session) {
          setAuthInfo('Konto opprettet og innlogget.');
        } else {
          setAuthInfo('Konto opprettet. Bekreft e-posten din før du logger inn.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          throw error;
        }

        setAuthInfo('Innlogging vellykket.');
      }
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    if (!supabase) {
      return;
    }

    setNotesNotice('');
    setNotesError('');

    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(error.message);
      return;
    }

    setAuthInfo('Du er logget ut.');
  }

  async function uploadNoteImage(image) {
    const safeName = sanitizeFilename(image.fileName || `note-image.${image.extension}`);
    const uniquePath = `${session.user.id}/${Date.now()}-${safeName}`;
    const fileResponse = await fetch(image.uri);
    const fileBuffer = await fileResponse.arrayBuffer();

    const { error: uploadError } = await supabase.storage.from(STORAGE_BUCKET).upload(uniquePath, fileBuffer, {
      contentType: image.mimeType,
      upsert: false,
    });

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicUrlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(uniquePath);

    return {
      imagePath: uniquePath,
      imageUrl: publicUrlData.publicUrl,
    };
  }

  async function removeStoredImage(path) {
    if (!path) {
      return;
    }

    try {
      await supabase.storage.from(STORAGE_BUCKET).remove([path]);
    } catch (_error) {
      // Storage cleanup is best-effort so note operations still complete.
    }
  }

  async function handleSaveNote({ noteId, title, content, draftImage }) {
    if (!supabase || !session) {
      return false;
    }

    const existingNote = noteId ? notes.find((item) => item.id === noteId) : null;
    const existingImagePath = existingNote?.image_path ?? null;
    let uploadedImagePath = null;
    let nextImagePath = existingImagePath;
    let nextImageUrl = existingNote?.image_url ?? null;
    let saveNotice = noteId ? 'Notatet ble oppdatert.' : 'Notatet ble opprettet.';

    setMutationBusy(true);
    setMutationLabel(draftImage?.kind === 'local' ? 'Laster opp bilde...' : 'Lagrer notat...');
    setNotesError('');
    setNotesNotice('');

    try {
      if (draftImage?.kind === 'local') {
        const uploadedImage = await uploadNoteImage(draftImage);
        uploadedImagePath = uploadedImage.imagePath;
        nextImagePath = uploadedImage.imagePath;
        nextImageUrl = uploadedImage.imageUrl;
      } else if (!draftImage) {
        nextImagePath = null;
        nextImageUrl = null;
      }

      setMutationLabel('Lagrer notat...');

      const payload = noteId
        ? {
            title,
            content,
            image_path: nextImagePath,
            image_url: nextImageUrl,
            updated_at: new Date().toISOString(),
          }
        : {
            title,
            content,
            author_id: session.user.id,
            author_email: session.user.email,
            image_path: nextImagePath,
            image_url: nextImageUrl,
            updated_at: new Date().toISOString(),
          };

      const query = noteId
        ? supabase.from('notes').update(payload).eq('id', noteId).select().single()
        : supabase.from('notes').insert(payload).select().single();

      const { data, error } = await query;

      if (error) {
        throw error;
      }

      const shouldDeletePreviousImage =
        existingImagePath &&
        ((draftImage?.kind === 'local' && existingImagePath !== nextImagePath) || !draftImage);

      if (shouldDeletePreviousImage) {
        await removeStoredImage(existingImagePath);
      }

      if (!noteId && notificationStatus === 'granted') {
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: `Nytt notat: ${title}`,
              body: 'Notatet ble lagret og er klart til å leses.',
              data: { noteId: data.id },
            },
            trigger: null,
          });
        } catch (_error) {
          saveNotice = 'Notatet ble opprettet, men varslet kunne ikke vises.';
        }
      }

      await fetchNotesPage({ reset: true, showSpinner: false });
      setNotesNotice(saveNotice);
      return true;
    } catch (error) {
      if (uploadedImagePath) {
        await removeStoredImage(uploadedImagePath);
      }

      setNotesError(error.message);
      return false;
    } finally {
      setMutationBusy(false);
      setMutationLabel('');
    }
  }

  async function handleDeleteNote(noteId) {
    if (!supabase) {
      return false;
    }

    const existingNote = notes.find((item) => item.id === noteId);

    setMutationBusy(true);
    setMutationLabel('Sletter notat...');
    setNotesError('');
    setNotesNotice('');

    const { error } = await supabase.from('notes').delete().eq('id', noteId);

    if (error) {
      setNotesError(error.message);
      setMutationBusy(false);
      setMutationLabel('');
      return false;
    }

    if (existingNote?.image_path) {
      await removeStoredImage(existingNote.image_path);
    }

    await fetchNotesPage({ reset: true, showSpinner: false });
    setNotesNotice('Notatet ble slettet.');
    setMutationBusy(false);
    setMutationLabel('');
    return true;
  }

  function clearCameraDraft() {
    setCapturedImage(null);
  }

  function openCamera(navigation) {
    navigation.navigate('NoteCamera');
  }

  function handleCameraCapture(image) {
    setCapturedImage(image);
  }

  if (booting) {
    return <LoadingScreen label="Starter appen..." />;
  }

  return (
    <AppShell
      session={session}
      notes={notes}
      authBusy={authBusy}
      notesLoading={notesLoading}
      refreshing={refreshing}
      loadingMore={loadingMore}
      hasMoreNotes={hasMoreNotes}
      mutationBusy={mutationBusy}
      mutationLabel={mutationLabel}
      notificationStatus={notificationStatus}
      authError={authError}
      authInfo={authInfo}
      notesError={notesError}
      notesNotice={notesNotice}
      capturedImage={capturedImage}
      onAuthSubmit={handleAuthSubmit}
      onLogout={handleLogout}
      onRefresh={() => fetchNotesPage({ reset: true, showSpinner: false })}
      onLoadMore={() => fetchNotesPage({ reset: false, showSpinner: false })}
      onDeleteNote={handleDeleteNote}
      onSaveNote={handleSaveNote}
      onLoadNote={fetchNoteById}
      onOpenCamera={openCamera}
      onCaptureFromCamera={handleCameraCapture}
      clearCameraDraft={clearCameraDraft}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f6f4f1',
  },
  headerTitle: {
    fontWeight: '700',
    color: '#2b2a28',
  },
  headerAction: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#efe8e0',
  },
  headerActionText: {
    color: '#5c4631',
    fontSize: 13,
    fontWeight: '700',
  },
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f6f4f1',
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    color: '#5f5a54',
  },
  configCard: {
    margin: 20,
    marginTop: 32,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e9e0d6',
    gap: 12,
  },
  configTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#2b2a28',
  },
  configText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#4f4b46',
  },
  configCodeBlock: {
    backgroundColor: '#2b2a28',
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  configCode: {
    color: '#fef7ee',
    fontSize: 13,
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'monospace',
    }),
  },
  authContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
    gap: 18,
  },
  authHero: {
    gap: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    color: '#7d5c3f',
  },
  authTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#2b2a28',
  },
  authSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#5f5a54',
  },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#ebe3da',
    borderRadius: 18,
    padding: 4,
  },
  modeButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: '#ffffff',
  },
  modeButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6a635d',
  },
  modeButtonTextActive: {
    color: '#2b2a28',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e9e0d6',
    gap: 12,
  },
  formContent: {
    padding: 20,
    paddingBottom: 32,
    gap: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2b2a28',
  },
  input: {
    backgroundColor: '#fffdf9',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e4dbd1',
    fontSize: 16,
    color: '#2b2a28',
  },
  textArea: {
    minHeight: 220,
    backgroundColor: '#fffdf9',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e4dbd1',
    fontSize: 16,
    color: '#2b2a28',
  },
  primaryButton: {
    backgroundColor: '#7d5c3f',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fffaf2',
  },
  secondaryButton: {
    backgroundColor: '#f6e6e4',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#973b32',
  },
  ghostButton: {
    flex: 1,
    backgroundColor: '#efe8e0',
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  ghostButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#5c4631',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  formHint: {
    fontSize: 13,
    lineHeight: 19,
    color: '#6d6862',
  },
  listHeader: {
    gap: 10,
    marginBottom: 8,
  },
  listContent: {
    padding: 20,
    paddingBottom: 120,
  },
  listFooter: {
    paddingTop: 4,
    gap: 10,
  },
  listFooterText: {
    textAlign: 'center',
    fontSize: 13,
    color: '#6c665f',
  },
  noteCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ece2d8',
    marginBottom: 12,
    gap: 10,
  },
  noteTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2b2a28',
  },
  noteMeta: {
    fontSize: 13,
    color: '#6c665f',
  },
  notePreview: {
    fontSize: 15,
    lineHeight: 21,
    color: '#4c4742',
  },
  noteTimestamp: {
    fontSize: 12,
    color: '#8c867f',
  },
  noteImage: {
    width: '100%',
    borderRadius: 16,
    backgroundColor: '#ebe3da',
  },
  noteImageCard: {
    height: 190,
  },
  noteImageDetail: {
    height: 280,
  },
  noteImagePreview: {
    maxHeight: 260,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  emptyState: {
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2b2a28',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#66615b',
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#2b2a28',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: {
    color: '#fef7ee',
    fontSize: 28,
    fontWeight: '700',
  },
  detailContentWrapper: {
    padding: 20,
    gap: 10,
  },
  detailTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#2b2a28',
  },
  detailMeta: {
    fontSize: 13,
    color: '#6b665f',
  },
  detailBody: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 24,
    color: '#4c4742',
  },
  detailActions: {
    marginTop: 18,
    gap: 10,
  },
  banner: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  bannerSuccess: {
    backgroundColor: '#e4f2df',
    borderWidth: 1,
    borderColor: '#b9d5b0',
  },
  bannerError: {
    backgroundColor: '#f9e0dc',
    borderWidth: 1,
    borderColor: '#e5b4ab',
  },
  bannerText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#3d3935',
  },
  imageSection: {
    gap: 10,
  },
  imageActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  imagePlaceholder: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e9e0d6',
    borderStyle: 'dashed',
    padding: 18,
    gap: 6,
  },
  imagePlaceholderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2b2a28',
  },
  imagePlaceholderText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#66615b',
  },
  imagePreviewCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e9e0d6',
    padding: 14,
    gap: 12,
  },
  imagePreviewMeta: {
    gap: 4,
  },
  imagePreviewTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2b2a28',
  },
  imagePreviewText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#66615b',
  },
  uploadStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff6e2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ead09a',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  uploadStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#5c4631',
  },
  infoPill: {
    backgroundColor: '#e7eef8',
    borderColor: '#c0d0ea',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoPillText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#2f4c73',
  },
  cameraScreen: {
    flex: 1,
    backgroundColor: '#1a1816',
  },
  cameraViewport: {
    flex: 1,
    margin: 16,
    marginBottom: 12,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#2b2a28',
  },
  cameraPreview: {
    flex: 1,
  },
  cameraControls: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  cameraPermissionCard: {
    margin: 20,
    marginTop: 32,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e9e0d6',
    gap: 12,
  },
  cameraPausedState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2b2a28',
  },
  cameraPausedText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fef7ee',
  },
  cameraActionButton: {
    flex: 1,
  },
  cameraActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
});
