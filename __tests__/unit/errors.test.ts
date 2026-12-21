import { Platform } from 'react-native';
import { apiErrorMessage, withoutSalesPrompt, razorpayErrorMessage, PAYMENT_CANCELLED_MESSAGE, PAYMENT_NETWORK_MESSAGE } from '../../src/utils/errors';

describe('apiErrorMessage', () => {
  it('shows the server message from an axiosInstance rejection', () => {
    expect(apiErrorMessage({ status: 400, message: 'Minimum budget is ₹500', data: { message: 'Minimum budget is ₹500' } }, 'fallback'))
      .toBe('Minimum budget is ₹500');
  });
  it('uses data.error when there is no message', () => {
    expect(apiErrorMessage({ status: 403, data: { error: 'Plan limit reached' } }, 'fallback')).toBe('Plan limit reached');
  });
  it('explains a network failure', () => {
    expect(apiErrorMessage({ message: 'Network Error' }, 'fallback')).toMatch(/internet/);
  });
  it('falls back when the server gave no text', () => {
    expect(apiErrorMessage({ status: 500, message: 'Request failed with status code 500', data: {} }, 'fallback')).toBe('fallback');
    expect(apiErrorMessage(undefined, 'fallback')).toBe('fallback');
  });
});

describe('razorpayErrorMessage (Android)', () => {
  beforeAll(() => { (Platform as any).OS = 'android'; });
  it('never shows the raw JSON from a closed checkout', () => {
    const err = {
      code: 0,
      description: '{"error":{"code":"BAD_REQUEST_ERROR","description":"undefined","source":"customer","step":"payment_authentication","reason":"payment_error","metadata":{}}}',
    };
    expect(razorpayErrorMessage(err)).toBe(PAYMENT_CANCELLED_MESSAGE);
  });
  it('Android code 2 is a network error, not a cancel', () => {
    expect(razorpayErrorMessage({ code: 2, description: 'Network error' })).toBe(PAYMENT_NETWORK_MESSAGE);
  });
  it('Android code 0 with a plain cancel description', () => {
    expect(razorpayErrorMessage({ code: 0, description: '{"error":{"reason":"payment_cancelled","description":"undefined"}}' })).toBe(PAYMENT_CANCELLED_MESSAGE);
  });
  it('shows a readable bank/card reason from the JSON', () => {
    const err = { code: 0, description: '{"error":{"description":"Your payment was declined by the bank.","source":"bank","reason":"payment_failed"}}' };
    expect(razorpayErrorMessage(err)).toBe('Your payment was declined by the bank.');
  });
  it('shows the server message when the order call failed before checkout', () => {
    const err = { status: 400, message: 'This amount is more than we can accept', data: { message: 'This amount is more than we can accept' } };
    expect(razorpayErrorMessage(err, 'fallback')).toBe('This amount is more than we can accept');
  });
});

describe('razorpayErrorMessage (iOS)', () => {
  beforeAll(() => { (Platform as any).OS = 'ios'; });
  it('code 2 is a cancel', () => {
    expect(razorpayErrorMessage({ code: 2, description: 'Payment Cancelled' })).toBe(PAYMENT_CANCELLED_MESSAGE);
  });
  it('code 0 is a network error', () => {
    expect(razorpayErrorMessage({ code: 0, description: 'Network error' })).toBe(PAYMENT_NETWORK_MESSAGE);
  });
});

// Google Play: the app may not steer people to where plans and bids are sold.
describe('withoutSalesPrompt', () => {
  // The four messages the server sends today.
  it.each([
    ['You have no Bids remaining. Buy more Bids to keep applying.', 'You have no Bids remaining.'],
    [
      'You have reached your plan limit of 2 client account(s), including your default Client account. Upgrade to Plus for more.',
      'You have reached your plan limit of 2 client account(s), including your default Client account.',
    ],
    [
      'Agency Basic includes up to 3 team members (pending invites count). Upgrade to Agency Plus for unlimited members.',
      'Agency Basic includes up to 3 team members (pending invites count).',
    ],
    ['Upgrade to the Plus Plan to upload resume videos.', "This isn't included in your current plan."],
  ])('drops the sales sentence from "%s"', (message, shown) => {
    expect(withoutSalesPrompt(message)).toBe(shown);
    expect(apiErrorMessage({ status: 403, data: { error: message } }, 'fallback')).toBe(shown);
  });
  it('leaves other messages alone', () => {
    const message = 'Your wallet has ₹1,250.50. Contact support@vertowork.com to withdraw it first.';
    expect(withoutSalesPrompt(message)).toBe(message);
  });
});
