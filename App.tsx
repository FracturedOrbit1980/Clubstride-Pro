import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Platform, Pressable, StatusBar as RNStatusBar, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/core/context/AuthContext';
import { SyncQueueProvider } from './src/core/sync';
import { AttendanceScreen } from './src/features/coach/screens/AttendanceScreen';
import { LiteWeekScreen } from './src/features/coach/screens/LiteWeekScreen';
import { PlayerProfileScreen } from './src/features/coach/screens/PlayerProfileScreen';
import { SetupScreen } from './src/features/coach/screens/SetupScreen';
import { SharedProfileScreen } from './src/features/coach/screens/SharedProfileScreen';
import { SquadScreen } from './src/features/coach/screens/SquadScreen';
import { MatchDayScreen } from './src/features/coach/screens/MatchDayScreen';
import { ParentOverviewScreen } from './src/features/parent/screens/ParentOverviewScreen';
import type { SquadPlayerRow } from './src/features/coach/attendance/squad';
import { shareCodeFromUrl } from './src/features/coach/player/shareCode';
import { inviteCodeFromUrl } from './src/features/shared/inviteCodes';
import { readPendingInvite, redeemInvite, savePendingInvite } from './src/features/shared/invites';
import { ScreenFrame } from './src/features/shared/components/ScreenFrame';
import { useAppLayout } from './src/features/shared/layout';
import { loadAppMode, saveAppMode, type AppMode } from './src/features/shared/appMode';
import { ForgotPasswordScreen } from './src/features/shared/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from './src/features/shared/screens/ResetPasswordScreen';
import { SettingsScreen } from './src/features/shared/screens/SettingsScreen';
import { SignInScreen } from './src/features/shared/screens/SignInScreen';
import { SignUpScreen } from './src/features/shared/screens/SignUpScreen';
import { SyncStatusBanner } from './src/features/shared/components/SyncStatusBanner';
import { BrandLockup } from './src/features/shared/components/BrandLockup';
import { COACH_TABS, MANAGER_TABS, PARENT_TABS, PLAYER_TABS, TabBar, type ProTab } from './src/features/shared/components/TabBar';
import { ClubAdminScreen } from './src/features/admin/screens/ClubAdminScreen';
import { ClubOfficeScreen } from './src/features/admin/screens/ClubOfficeScreen';
import { PlayerHomeScreen } from './src/features/player/screens/PlayerHomeScreen';
import { OnboardingScreen } from './src/features/shared/screens/OnboardingScreen';
import { ci } from './src/features/shared/ci';
import { ClubRosterProvider, useClubRoster } from './src/features/shared/ClubRosterProvider';

/**
 * Every AuthStatus gets a screen. 'noProfile' means the signup trigger never wrote public.users,
 * and 'profileUnavailable' means the app could not ask - telling them apart is the whole reason
 * AuthContext defines both, so neither is folded into a spinner or a silent sign-out.
 */
const Problem: React.FC<{ title: string; body: string }> = ({ title, body }) => {
  const { refreshProfile, signOut } = useAuth();
  return (
    <View style={styles.center}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <View style={styles.row}>
        <Pressable style={styles.action} onPress={() => void refreshProfile()}>
          <Text style={styles.actionLabel}>Try again</Text>
        </Pressable>
        <Pressable style={styles.action} onPress={() => void signOut()}>
          <Text style={styles.actionLabel}>Sign out</Text>
        </Pressable>
      </View>
    </View>
  );
};

// 'player' is a drill-down from the Squad or Family tab, not another tab in the dock.
type RootView = ProTab | 'lite' | 'player';
type AuthView = 'signIn' | 'signUp' | 'forgot';

const Root: React.FC = () => {
  const { status, recovery, preview: authPreview, user, refreshProfile, demoRole, startDemo, endDemo } = useAuth();
  const { membership, local, preview, previewPlayers, revision, warning } = useClubRoster();
  const layout = useAppLayout();
  const rosterScope = `${local?.installationId ?? (authPreview ? 'demo' : 'cloud')}|${user?.id ?? ''}|${membership?.teamId ?? ''}|${membership?.role ?? ''}`;
  const previousScope = useRef(rosterScope);
  const [playerScope, setPlayerScope] = useState('');
  const [view, setView] = useState<RootView>('squad');
  const [mode, setMode] = useState<AppMode>('pro');
  const [modeReady, setModeReady] = useState(false);
  const [authView, setAuthView] = useState<AuthView>('signIn');
  // Signed out opens the device's Lite squad, or samples when none exists.
  const [showAuth, setShowAuth] = useState(false);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [clubSection, setClubSection] = useState<'players' | 'adults'>('players');
  const [firstRegisterHint, setFirstRegisterHint] = useState(false);
  const [player, setPlayer] = useState<SquadPlayerRow | null>(null);
  const selectedPlayer = player && playerScope === rosterScope
    ? preview && warning ? null : previewPlayers.find(next => next.id === player.id) ?? null
    : null;
  // A parent is not a junior coach: the squad list, the register and training are coaching
  // controls, and `local` keeps a read-only device squad out of this branch.
  const isParent = membership?.role === 'parent' && !local;
  const isPlayer = membership?.role === 'player' && !local;
  // The club page belongs to the seat that assigns the others, so a coach keeps the three-tab dock.
  const isManager = membership?.role === 'manager' && !local;
  const isCoach = membership?.role === 'coach' && !local;
  const homeView: ProTab = isPlayer ? 'card' : isParent ? 'family' : 'squad';

  useEffect(() => {
    if (previousScope.current !== rosterScope || (player && !selectedPlayer)) {
      previousScope.current = rosterScope;
      setPlayer(null);
      setView(current => (current === 'player' ? homeView : current));
    }
  }, [rosterScope, player, selectedPlayer, revision, homeView]);
  // The dock changes with the role, and so must the tab under it: an account that lands on 'squad'
  // from the stored view would otherwise be shown an empty body with no way to reach Family.
  useEffect(() => {
    setView(current =>
      current === 'lite' || current === 'settings' || current === 'player' ? current : homeView);
  }, [homeView]);
  // A share link outranks the rest of the app: the code is the credential, so this has to open
  // for a visitor with no account at all.
  const [sharedCode, setSharedCode] = useState<string | null>(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? shareCodeFromUrl(window.location.href) : null,
  );

  useEffect(() => {
    let alive = true;
    void loadAppMode().then(stored => {
      if (!alive) return;
      setMode(stored);
      setView(stored === 'lite' ? 'lite' : homeView);
      setModeReady(true);
    });
    void AsyncStorage.getItem('cs.onboarded.v1').then(value => {
      if (alive) setOnboarded(value === '1');
    });
    void AsyncStorage.getItem('cs.first-register.v1').then(value => {
      if (alive) setFirstRegisterHint(value !== '1');
    });
    return () => {
      alive = false;
    };
  }, []);

  // Native has no window.location, so the link arrives as an initial URL or a launch event.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    void Linking.getInitialURL().then(url => {
      if (!alive || !url) return;
      const code = shareCodeFromUrl(url);
      if (code) setSharedCode(code);
    });
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const code = shareCodeFromUrl(url);
      if (code) setSharedCode(code);
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (status !== 'signedOut') setShowAuth(false);
  }, [status]);

  useEffect(() => {
    const takeInvite = async (raw: string | null): Promise<void> => {
      const code = raw ? inviteCodeFromUrl(raw) : null;
      if (!code) return;
      await savePendingInvite(code);
      if (status === 'signedOut') setShowAuth(true);
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      void takeInvite(window.location.href);
    } else {
      void Linking.getInitialURL().then(url => takeInvite(url ?? null));
    }
    const subscription = Linking.addEventListener('url', ({ url }) => {
      void takeInvite(url);
    });
    return () => subscription.remove();
  }, [status]);

  useEffect(() => {
    if (status !== 'ready' || !user) return;
    let alive = true;
    void (async () => {
      const pending = await readPendingInvite();
      if (!pending || !alive) return;
      const result = await redeemInvite(pending);
      if (!alive) return;
      if (!result.error) {
        await refreshProfile();
      }
    })();
    return () => {
      alive = false;
    };
  }, [refreshProfile, status, user]);

  const changeMode = async (next: AppMode): Promise<string | null> => {
    setMode(next);
    setView(next === 'lite' ? 'lite' : homeView);
    return saveAppMode(next);
  };

  const go = (next: RootView): void => {
    setView(next);
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('screen', next);
    window.history.pushState({ screen: next }, '', url.toString());
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPop = () => {
      const screen = new URL(window.location.href).searchParams.get('screen');
      if (screen === 'player' || screen === 'lite' || screen === 'settings' || screen === 'squad' || screen === 'register' || screen === 'training' || screen === 'match' || screen === 'club' || screen === 'family' || screen === 'card') {
        setView(screen);
      } else {
        setView(homeView);
        setPlayer(null);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [homeView]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sharedCode) {
        setSharedCode(null);
        return true;
      }
      if (showAuth) {
        if (authView !== 'signIn') setAuthView('signIn');
        else setShowAuth(false);
        return true;
      }
      if (view === 'player' || player) {
        setPlayer(null);
        setView(mode === 'lite' ? 'lite' : homeView);
        return true;
      }
      if (view !== homeView && view !== 'lite') {
        setView(mode === 'lite' ? 'lite' : homeView);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [authView, homeView, mode, player, sharedCode, showAuth, view]);

  // Keeps the address bar honest: a code typed into Settings becomes a link the family can keep,
  // and closing the report takes the code back out instead of leaving it in the history.
  const setWebShareParam = (code: string | null): void => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (code) url.searchParams.set('player', code);
    else url.searchParams.delete('player');
    window.history.replaceState(null, '', url.toString());
  };

  const openSharedCode = (code: string): void => {
    setSharedCode(code);
    setWebShareParam(code);
  };

  const closeShared = (): void => {
    setSharedCode(null);
    setWebShareParam(null);
  };

  // A recovery link outranks every other screen: the exchange signs the user in, so waiting
  // for status would flash Settings before asking for the new password.
  if (recovery.active) return <ResetPasswordScreen tier={mode} />;

  if (status === 'loading' || !modeReady || onboarded === null) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <BrandLockup size={36} />
        <Text style={styles.body}>Loading your club...</Text>
      </View>
    );
  }

  if (sharedCode) {
    return (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <SharedProfileScreen code={sharedCode} tier={mode} onClose={closeShared} onOpenCode={openSharedCode} />
      </View>
    );
  }

  if (status === 'signedOut' && !onboarded && !showAuth && !sharedCode) {
    return (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <OnboardingScreen
          onSample={() => {
            void AsyncStorage.setItem('cs.onboarded.v1', '1');
            setOnboarded(true);
          }}
          onDemo={() => {
            void AsyncStorage.setItem('cs.onboarded.v1', '1');
            setOnboarded(true);
            startDemo('manager');
          }}
          onSignIn={() => {
            void AsyncStorage.setItem('cs.onboarded.v1', '1');
            setOnboarded(true);
            setShowAuth(true);
          }}
        />
      </View>
    );
  }

  if (status === 'signedOut' && showAuth && !demoRole) {
    const back = () => {
      setShowAuth(false);
      setAuthView('signIn');
    };
    if (authView === 'signUp') return <SignUpScreen tier={mode} onBack={() => setAuthView('signIn')} onPreview={back} />;
    if (authView === 'forgot') return <ForgotPasswordScreen tier={mode} onBack={() => setAuthView('signIn')} onPreview={back} />;
    return (
      <SignInScreen
        tier={mode}
        onCreateAccount={() => setAuthView('signUp')}
        onForgotPassword={() => setAuthView('forgot')}
        onBack={back}
      />
    );
  }

  if (status === 'noProfile') {
    return (
      <Problem
        title="No profile for this account"
        body="Your login exists, but the club database has no matching profile row, so nothing can be read or written for you. This is a backend problem, not a mistake you made - sign out and back in once, and if it stays, the account needs a profile row created."
      />
    );
  }

  if (status === 'profileUnavailable') {
    return (
      <Problem
        title="Cannot reach the club database"
        body="The app could not read your profile or squads. Anything you record now stays on this phone until the connection returns."
      />
    );
  }

  const activeTab: ProTab = view === 'lite' || view === 'player' ? homeView : view;

  const openPlayer = (next: SquadPlayerRow): void => {
    setPlayerScope(rosterScope);
    setPlayer(next);
    if (!layout.split) go('player');
  };

  const tabs = isPlayer ? PLAYER_TABS : isParent ? PARENT_TABS : isManager || isCoach ? MANAGER_TABS : COACH_TABS;
  const showSplitPlayer = layout.split && selectedPlayer && (view === homeView || view === 'player');

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {mode === 'lite' && view === 'lite' ? (
        <ScreenFrame>
          <LiteWeekScreen key={rosterScope} onOpenSettings={() => go('settings')} onSwitchToPro={() => void changeMode('pro')} onOpenPlayer={openPlayer} />
        </ScreenFrame>
      ) : null}
      {mode === 'lite' && view === 'player' && selectedPlayer ? (
        <ScreenFrame>
          <PlayerProfileScreen
            key={`${rosterScope}|${selectedPlayer.id}`}
            player={selectedPlayer}
            backLabel="Lite"
            onBack={() => {
              setPlayer(null);
              setView('lite');
            }}
          />
        </ScreenFrame>
      ) : null}
      {mode === 'lite' && view === 'settings' ? (
        <ScreenFrame>
          <SettingsScreen
            key={rosterScope}
            mode={mode}
            onModeChange={changeMode}
            onOpenLite={() => setView('lite')}
            onSignIn={authPreview ? () => setShowAuth(true) : undefined}
            onOpenSharedProfile={openSharedCode}
          />
        </ScreenFrame>
      ) : null}
      {mode === 'pro' ? (
        <View style={[styles.proShell, layout.sideNav && styles.proShellWide]}>
          {layout.sideNav ? (
            <TabBar
              rail
              active={activeTab}
              tabs={tabs}
              onChange={go}

            />
          ) : null}
          <View style={styles.proMain}>
            <View style={[styles.proHeader, { maxWidth: layout.contentMax, width: '100%', alignSelf: 'center' }]}>
              <BrandLockup size={24} onPress={() => void changeMode('lite')} accessibilityLabel="Switch to Lite view" />
              <View style={styles.headerActions}>
                <Pressable
                  style={styles.headerChip}
                  onPress={() => void changeMode('lite')}
                  accessibilityRole="button"
                  accessibilityLabel="Switch to Lite view"
                >
                  <Text style={styles.headerChipLabel}>Lite</Text>
                </Pressable>
                {authPreview ? (
                  <Pressable
                    style={styles.headerSignIn}
                    onPress={() => {
                      endDemo();
                      setShowAuth(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Sign in"
                  >
                    <Text style={styles.headerSignInLabel}>Sign in</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {demoRole ? (
              <View style={styles.previewBanner}>
                <Text style={styles.previewTitle}>Demo · sample data</Text>
                <Text style={styles.previewBody}>
                  {layout.phone ? 'Sample data. Nothing is saved to a club.' : `You are walking through Clubstride FC as ${demoRole}. Nothing here is saved to a club.`}
                </Text>
                <View style={styles.demoRoles}>
                  {(['manager', 'coach', 'parent', 'player'] as const).map(role => (
                    <Pressable
                      key={role}
                      onPress={() => startDemo(role)}
                      accessibilityRole="button"
                      accessibilityLabel={`View the demo as ${role}`}
                      style={[styles.demoChip, demoRole === role && styles.demoChipOn]}
                    >
                      <Text style={[styles.demoChipLabel, demoRole === role && styles.demoChipLabelOn]}>{role}</Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => { endDemo(); setShowAuth(true); }} accessibilityRole="button" accessibilityLabel="Leave the demo" style={styles.demoChip}>
                    <Text style={styles.demoChipLabel}>Leave demo</Text>
                  </Pressable>
                </View>
              </View>
            ) : authPreview && !local ? (
              <View style={styles.previewBanner}>
                <Text style={styles.previewTitle}>Sample squad</Text>
                <Text style={styles.previewBody}>
                  You are looking at Clubstride FC, a sample bundled with the app. Sign in to manage your own club.
                </Text>
              </View>
            ) : null}
            {preview ? null : <SyncStatusBanner />}
            <ScreenFrame>
              <View style={styles.tabBody}>
                {isPlayer ? (
                  view === 'card' ? <View style={styles.pane}><PlayerHomeScreen key={rosterScope} /></View> : null
                ) : isParent ? (
                  view === 'family' || (layout.split && view === 'player') ? (
                    <View style={styles.pane}><ParentOverviewScreen key={rosterScope} onOpenChild={openPlayer} /></View>
                  ) : null
                ) : (
                  <>
                    {view === 'squad' || (layout.split && view === 'player') ? (
                      <View style={styles.pane}>
                        {firstRegisterHint && !authPreview ? (
                          <Pressable
                            onPress={() => {
                              void AsyncStorage.setItem('cs.first-register.v1', '1');
                              setFirstRegisterHint(false);
                              go('register');
                            }}
                            accessibilityRole="button"
                            accessibilityLabel="Open the register"
                            style={styles.firstHint}
                          >
                            <Text style={styles.firstHintLabel}>Next: take today's register</Text>
                          </Pressable>
                        ) : null}
                        <SquadScreen key={rosterScope} onOpenPlayer={openPlayer} selectedId={selectedPlayer?.id ?? null} />
                      </View>
                    ) : null}
                    {view === 'register' ? <View style={styles.pane}><AttendanceScreen key={rosterScope} onOpenSetup={() => go('training')} /></View> : null}
                    {view === 'training' ? <View style={styles.pane}><SetupScreen key={rosterScope} onOpenAttendance={() => {
                      void AsyncStorage.setItem('cs.first-register.v1', '1');
                      setFirstRegisterHint(false);
                      go('register');
                    }} /></View> : null}
                    {view === 'match' ? <View style={styles.pane}><MatchDayScreen key={rosterScope} /></View> : null}
                    {view === 'club' ? (
                      <View style={styles.pane}>
                        <ClubOfficeScreen role={isManager ? 'manager' : 'coach'} />
                        {isManager ? <ClubAdminScreen key={`${rosterScope}|${clubSection}`} onOpenPlayer={openPlayer} initialSection={clubSection} /> : null}
                      </View>
                    ) : null}
                  </>
                )}
                {showSplitPlayer && selectedPlayer ? (
                  <View style={styles.splitProfile}>
                    <PlayerProfileScreen
                      key={`${rosterScope}|${selectedPlayer.id}`}
                      player={selectedPlayer}
                      backLabel={isParent ? 'Family' : isPlayer ? 'Card' : 'Squad'}
                      embedded
                      onBack={() => {
                        setPlayer(null);
                        setView(homeView);
                      }}
                    />
                  </View>
                ) : null}
                {view === 'player' && selectedPlayer && !layout.split ? (
                  <View style={styles.pane}>
                    <PlayerProfileScreen
                      key={`${rosterScope}|${selectedPlayer.id}`}
                      player={selectedPlayer}
                      backLabel={isParent ? 'Family' : isPlayer ? 'Card' : 'Squad'}
                      onBack={() => setView(homeView)}
                    />
                  </View>
                ) : null}
                {view === 'settings' ? (
                  <View style={styles.pane}>
                    <SettingsScreen
                      key={rosterScope}
                      mode={mode}
                      onModeChange={changeMode}
                      onOpenLite={() => setView('lite')}
                      onSignIn={authPreview ? () => setShowAuth(true) : undefined}
                      onOpenSharedProfile={openSharedCode}
                      onOpenHandover={isManager ? () => {
                        setClubSection('adults');
                        go('club');
                      } : undefined}
                    />
                  </View>
                ) : null}
              </View>
            </ScreenFrame>
            {layout.sideNav ? null : (
              <TabBar
                active={activeTab}
                tabs={tabs}
                onChange={go}

              />
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const App: React.FC = () => (
  <AuthProvider>
    <SyncQueueProvider>
      <ClubRosterProvider>
        <Root />
      </ClubRosterProvider>
    </SyncQueueProvider>
  </AuthProvider>
);

export default App;

const topInset = Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 24) + 4 : Platform.OS === 'ios' ? 48 : 8;
const bottomInset = Platform.OS === 'ios' ? 12 : 0;

const styles = {
  screen: { flex: 1, backgroundColor: ci.color.background, paddingTop: topInset, paddingBottom: bottomInset },
  proShell: { flex: 1 },
  proShellWide: { flexDirection: 'row' },
  proMain: { flex: 1, minWidth: 0 },
  splitProfile: { flex: 1.15, minWidth: 0, borderLeftWidth: 1, borderLeftColor: ci.color.border },
  proHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', paddingHorizontal: 16, paddingBottom: 4, gap: 8 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerChip: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, justifyContent: 'center' },
  headerChipLabel: { color: ci.color.text, fontSize: 13, fontWeight: '700' },
  headerSignIn: { minHeight: 44, paddingHorizontal: 14, borderRadius: ci.radius.chip, backgroundColor: ci.color.primary, justifyContent: 'center' },
  headerSignInLabel: { color: ci.color.onPrimary, fontSize: 13, fontWeight: '800' },
  previewBanner: { marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 4 },
  previewTitle: { color: ci.color.accent, fontSize: 13, fontWeight: '800' },
  previewBody: { color: ci.color.muted, fontSize: 13, lineHeight: 18 },
  tabBody: { flex: 1, flexDirection: 'row' },
  pane: { flex: 1, minWidth: 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 24, backgroundColor: ci.color.background },
  title: { color: ci.color.text, fontSize: 18, fontWeight: '800' },
  body: { color: ci.color.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
  action: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, minHeight: 44, minWidth: 44, justifyContent: 'center' },
  actionLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '700' },
  firstHint: { marginHorizontal: 12, marginTop: 8, minHeight: 48, borderRadius: ci.radius.control, backgroundColor: ci.color.go, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  firstHintLabel: { color: ci.color.onGo, fontSize: 15, fontWeight: '800' },
  demoRoles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  demoChip: { minHeight: 36, paddingHorizontal: 10, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, justifyContent: 'center' },
  demoChipOn: { backgroundColor: ci.color.accent },
  demoChipLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '800', textTransform: 'capitalize' },
  demoChipLabelOn: { color: ci.color.onAccent },
} as const;
