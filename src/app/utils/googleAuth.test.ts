import { describe, expect, it } from 'vitest';
import { googleSignInErrorMessage } from './googleAuth';

describe('Google sign-in errors', () => {
  it('explains a mismatched popup response and asks for one retry', () => {
    expect(googleSignInErrorMessage(new Error('State is invalid'))).toContain('Close any other Google sign-in windows');
  });

  it('explains blocked popups', () => {
    expect(googleSignInErrorMessage(new Error('Popup was blocked'))).toContain('Allow popups for this site');
  });

  it('treats closing the Google window as cancellation, not an unhandled failure', () => {
    expect(googleSignInErrorMessage(new Error('Sign in was cancelled'))).toContain('cancelled');
  });

  it('explains connection failures', () => {
    expect(googleSignInErrorMessage(new Error('Failed to fetch'))).toContain('Check your internet connection');
  });

  it('explains a session that could not be persisted', () => {
    expect(googleSignInErrorMessage(new Error('session_not_saved'))).toContain('Allow site storage');
  });

  it('keeps an unknown provider error visible', () => {
    expect(googleSignInErrorMessage(new Error('Provider returned an error'))).toContain('Provider returned an error');
  });
});
