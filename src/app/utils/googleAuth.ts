const GOOGLE_ERROR_MESSAGES: Array<[RegExp, string]> = [
  [
    /state is invalid/i,
    'Google sign-in response did not match this attempt. Close any other Google sign-in windows and try again. / Google साइन-इन की पुष्टि नहीं हो सकी। अन्य Google विंडो बंद करके फिर प्रयास करें।',
  ],
  [
    /popup was blocked/i,
    'Your browser blocked the Google sign-in popup. Allow popups for this site and try again. / ब्राउज़र ने Google साइन-इन पॉपअप रोक दिया। पॉपअप की अनुमति दें और फिर प्रयास करें।',
  ],
  [
    /sign in was cancelled|sign-in was cancelled|access_denied/i,
    'Google sign-in was cancelled. Select Continue with Google when you are ready. / Google साइन-इन रद्द किया गया। तैयार होने पर Continue with Google चुनें।',
  ],
  [
    /failed to fetch|network|load failed/i,
    'Could not connect to Google sign-in. Check your internet connection and try again. / Google साइन-इन से संपर्क नहीं हो सका। इंटरनेट जांचें और फिर प्रयास करें।',
  ],
  [
    /timed out|timeout/i,
    'Google sign-in timed out. Finish sign-in in the Google window or try again. / Google साइन-इन का समय समाप्त हो गया। Google विंडो में साइन-इन पूरा करें या फिर प्रयास करें।',
  ],
  [
    /no tokens received|session_not_saved/i,
    'Google signed you in, but the session could not be saved in this browser. Allow site storage and try again. / Google साइन-इन हुआ, लेकिन सत्र सहेजा नहीं जा सका। साइट स्टोरेज की अनुमति दें और फिर प्रयास करें।',
  ],
];

export function googleSignInErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error || 'Unknown error');
  const matched = GOOGLE_ERROR_MESSAGES.find(([pattern]) => pattern.test(message));
  if (matched) return matched[1];
  return `Google sign-in failed: ${message}. Please try again. / Google साइन-इन विफल रहा। कृपया फिर प्रयास करें।`;
}
