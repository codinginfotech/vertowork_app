import { apiErrorMessage, razorpayErrorMessage, PAYMENT_CANCELLED_MESSAGE } from '../../src/utils/errors';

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

describe('razorpayErrorMessage', () => {
  it('never shows the raw JSON from a closed checkout', () => {
    const err = {
      code: 0,
      description: '{"error":{"code":"BAD_REQUEST_ERROR","description":"undefined","source":"customer","step":"payment_authentication","reason":"payment_error","metadata":{}}}',
    };
    expect(razorpayErrorMessage(err)).toBe(PAYMENT_CANCELLED_MESSAGE);
  });
  it('treats the SDK cancel code as cancelled', () => {
    expect(razorpayErrorMessage({ code: 2, description: 'Payment Cancelled' })).toBe(PAYMENT_CANCELLED_MESSAGE);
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
