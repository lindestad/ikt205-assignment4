import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AppShell, NoteDetailScreen, NoteEditorScreen } from '../App';

function createDeferred() {
  let resolve;
  let reject;

  const promise = new Promise((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, resolve, reject };
}

function createShellProps(overrides = {}) {
  return {
    session: null,
    notes: [],
    authBusy: false,
    notesLoading: false,
    refreshing: false,
    loadingMore: false,
    hasMoreNotes: false,
    mutationBusy: false,
    mutationLabel: '',
    notificationStatus: 'granted',
    authError: '',
    authInfo: '',
    notesError: '',
    notesNotice: '',
    capturedImage: null,
    onAuthSubmit: jest.fn(),
    onLogout: jest.fn(),
    onRefresh: jest.fn(),
    onLoadMore: jest.fn(),
    onDeleteNote: jest.fn(),
    onSaveNote: jest.fn(),
    onLoadNote: jest.fn(),
    onOpenCamera: jest.fn(),
    onCaptureFromCamera: jest.fn(),
    clearCameraDraft: jest.fn(),
    configured: true,
    ...overrides,
  };
}

describe('Assignment 4 requirements', () => {
  it('creates a valid note and navigates back to the list', async () => {
    const onSave = jest.fn().mockResolvedValue(true);
    const navigation = { goBack: jest.fn() };

    render(
      <NoteEditorScreen
        navigation={navigation}
        route={{ params: {} }}
        notes={[]}
        busy={false}
        busyLabel=""
        errorMessage=""
        onSave={onSave}
      />
    );

    fireEvent.changeText(screen.getByPlaceholderText('Skriv en tydelig tittel'), 'Sprintnotat');
    fireEvent.changeText(
      screen.getByPlaceholderText('Skriv hva teamet trenger å vite'),
      'Dette er et gyldig notat.'
    );
    fireEvent.press(screen.getByText('Lagre notat'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        noteId: undefined,
        title: 'Sprintnotat',
        content: 'Dette er et gyldig notat.',
        draftImage: null,
      });
    });

    await waitFor(() => {
      expect(navigation.goBack).toHaveBeenCalled();
    });
  });

  it('shows a loader while a single note is fetched and removes it after load', async () => {
    const deferred = createDeferred();
    const loadNote = jest.fn(() => deferred.promise);

    render(
      <NoteDetailScreen
        navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
        route={{ params: { noteId: 'note-1' } }}
        notes={[]}
        busy={false}
        errorMessage=""
        onDelete={jest.fn()}
        loadNote={loadNote}
      />
    );

    expect(screen.getByText('Henter notat...')).toBeTruthy();
    expect(screen.getByTestId('loading-indicator')).toBeTruthy();

    deferred.resolve({
      id: 'note-1',
      title: 'Fra databasen',
      content: 'Notatet ble hentet ferdig.',
      author_email: 'dev@example.com',
      updated_at: '2026-03-22T18:00:00.000Z',
    });

    expect(await screen.findByText('Fra databasen')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText('Henter notat...')).toBeNull();
    });
  });

  it('keeps protected content hidden when there is no logged-in user', async () => {
    render(<AppShell {...createShellProps({ session: null })} />);

    expect(screen.getByText('Logg inn for å se og dele jobbnotater med bilder og varsler.')).toBeTruthy();
    expect(screen.queryByLabelText('Opprett nytt notat')).toBeNull();
    expect(screen.queryByText('Ingen jobbnotater enda')).toBeNull();
  });

  it('loads the next page when the user presses Last mer', async () => {
    const onLoadMore = jest.fn();

    render(
      <AppShell
        {...createShellProps({
          session: { user: { id: 'user-1', email: 'dev@example.com' } },
          notes: [
            {
              id: 'note-1',
              title: 'Første notat',
              content: 'Innhold',
              author_email: 'dev@example.com',
              updated_at: '2026-03-22T18:00:00.000Z',
            },
          ],
          hasMoreNotes: true,
          onLoadMore,
        })}
      />
    );

    fireEvent.press(screen.getByText('Last mer'));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });
});
