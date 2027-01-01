import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

// Google sign-in comes back here (`signInWithGoogle`). On the web, this page runs in the sign-in window: hand the
// result to the app window and close. On Android, the app can be opened on this address: just go home.
WebBrowser.maybeCompleteAuthSession();

export default function AuthCallback() {
  return <Redirect href="/" />;
}
