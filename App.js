// Brainfeed — native shell.
// A single full-screen WebView over the live Brainfeed web app
// (https://richdotcom-ops.github.io/brainfeed-app/). All content,
// state (localStorage), and updates live in the web app; this shell
// provides the App Store presence, icon, splash, and native chrome.
// This build needs an internet connection — if the page cannot load,
// a friendly offline screen with Retry is shown instead.
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { WebView } from 'react-native-webview';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Daily reminder notifications are for when the user is away from the
// app — never pop a banner, play a sound, or set a badge while the app
// is in the foreground.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const REMINDER_TITLE = 'Brainfeed';
const REMINDER_BODY =
  'Your daily scroll is ready — learn something new in under a minute.';
const REMINDER_HOUR = 9;
const REMINDER_MINUTE = 0;

// Replace whatever is scheduled with exactly one daily 9:00 AM
// reminder, so repeated calls can never stack up duplicates.
async function scheduleDailyReminder() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: REMINDER_TITLE,
      body: REMINDER_BODY,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: REMINDER_HOUR,
      minute: REMINDER_MINUTE,
    },
  });
}

// Ask for notification permission if we don't already have it; when
// granted, (re)schedule the daily reminder. Returns whether the
// reminder ends up active.
async function ensureReminderWithPermission() {
  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted) {
    const requested = await Notifications.requestPermissionsAsync();
    granted = requested.granted;
  }
  if (granted) {
    await scheduleDailyReminder();
  }
  return granted;
}

const HOME_URL = 'https://richdotcom-ops.github.io/brainfeed-app/';
const HOME_HOST = 'richdotcom-ops.github.io';
const CREAM = '#FBF7EF';
const INK = '#111111';
const AMBER = '#F2A93B';
const GRAY = '#6E6A61';

function LoadingScreen() {
  return (
    <View style={styles.center}>
      <Image source={require('./assets/icon.png')} style={styles.logo} />
      <ActivityIndicator size="large" color={AMBER} style={styles.spinner} />
      <Text style={styles.loadingText}>Loading your feed…</Text>
    </View>
  );
}

export default function App() {
  const webRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const splashHidden = useRef(false);

  const hideSplash = useCallback(() => {
    if (!splashHidden.current) {
      splashHidden.current = true;
      SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  const retry = useCallback(() => {
    setFailed(false);
    if (webRef.current) {
      webRef.current.reload();
    }
  }, []);

  // Bridge messages from the web app. Notification contract:
  //   { type: 'notifications', action: 'request' }
  //     → ask for permission; if granted, schedule the daily reminder.
  //   { type: 'notifications', action: 'set', enabled: true }
  //     → ensure permission and schedule the daily reminder.
  //   { type: 'notifications', action: 'set', enabled: false }
  //     → cancel all scheduled notifications.
  // Anything else (or malformed JSON) is ignored silently.
  const handleMessage = useCallback((event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch (e) {
      return;
    }
    if (!msg || msg.type !== 'notifications') {
      return;
    }
    (async () => {
      try {
        if (msg.action === 'request') {
          const requested = await Notifications.requestPermissionsAsync();
          if (requested.granted) {
            await scheduleDailyReminder();
          }
        } else if (msg.action === 'set' && msg.enabled === false) {
          await Notifications.cancelAllScheduledNotificationsAsync();
        } else if (msg.action === 'set' && msg.enabled === true) {
          await ensureReminderWithPermission();
        }
      } catch (e) {
        // Notification failures must never take the shell down.
      }
    })();
  }, []);

  // Keep navigation inside the app for the Brainfeed site itself;
  // anything else (external links) opens in the system browser.
  const shouldStart = useCallback((request) => {
    try {
      const url = new URL(request.url);
      if (
        url.protocol === 'about:' ||
        url.hostname === HOME_HOST ||
        url.hostname.endsWith('.github.io')
      ) {
        return true;
      }
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        Linking.openURL(request.url).catch(() => {});
        return false;
      }
      return true;
    } catch (e) {
      return true;
    }
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" backgroundColor={CREAM} />
      {failed ? (
        <View style={styles.center}>
          <Image source={require('./assets/icon.png')} style={styles.logo} />
          <Text style={styles.errorTitle}>You&apos;re offline</Text>
          <Text style={styles.errorBody}>
            Brainfeed needs the internet to load your cards. Check your
            connection and try again.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={retry} activeOpacity={0.85}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          ref={webRef}
          source={{ uri: HOME_URL }}
          style={styles.web}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => <LoadingScreen />}
          onLoadEnd={hideSplash}
          onError={() => {
            hideSplash();
            setFailed(true);
          }}
          onHttpError={(e) => {
            // Only fail the whole app for the main page itself, not a
            // missing asset or subresource.
            const { statusCode, url } = e.nativeEvent;
            if (statusCode >= 400 && (url === HOME_URL || url === HOME_URL.slice(0, -1))) {
              hideSplash();
              setFailed(true);
            }
          }}
          onShouldStartLoadWithRequest={shouldStart}
          onMessage={handleMessage}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          allowsBackForwardNavigationGestures={false}
          contentInsetAdjustmentBehavior="never"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: CREAM,
  },
  web: {
    flex: 1,
    backgroundColor: CREAM,
  },
  center: {
    flex: 1,
    backgroundColor: CREAM,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logo: {
    width: 120,
    height: 120,
    borderRadius: 26,
  },
  spinner: {
    marginTop: 28,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '600',
    color: GRAY,
  },
  errorTitle: {
    marginTop: 24,
    fontSize: 26,
    fontWeight: '800',
    color: INK,
  },
  errorBody: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    color: GRAY,
  },
  retryBtn: {
    marginTop: 26,
    backgroundColor: INK,
    paddingHorizontal: 38,
    paddingVertical: 14,
    borderRadius: 999,
  },
  retryText: {
    color: CREAM,
    fontSize: 16,
    fontWeight: '700',
  },
});
