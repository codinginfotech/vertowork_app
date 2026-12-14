/**
 * Funds an existing job's escrow: order, Razorpay checkout, verification.
 * Same flow as the website's chat (ClientPaymentScreen is different: it creates
 * a new job from a draft, so it can't be used for a job that already exists).
 */
import RazorpayCheckout from 'react-native-razorpay';
import { createEscrowOrder, verifyEscrowPayment } from '../api/chatApi';
import { razorpayErrorMessage } from './errors';

export async function fundJobEscrow(jobId: string): Promise<void> {
  const order = await createEscrowOrder(jobId);

  let payment: any;
  try {
    payment = await RazorpayCheckout.open({
      key: order.razorpayKeyId,
      amount: order.amountInPaise,
      currency: order.currency || 'INR',
      order_id: order.orderId,
      name: 'VertoWork - Escrow Deposit',
      description: `Fund Job Budget (${order.totalAmount})`,
      theme: { color: '#1B365D' },
    } as any);
  } catch (err: any) {
    throw new Error(razorpayErrorMessage(err));
  }

  // Refusals carry a body worth reading (REFUNDED_TO_WALLET still means funded).
  let result: any;
  try {
    result = await verifyEscrowPayment({
      jobId,
      razorpay_order_id: payment.razorpay_order_id,
      razorpay_payment_id: payment.razorpay_payment_id,
      razorpay_signature: payment.razorpay_signature,
    });
  } catch (err: any) {
    result = err?.data;
    if (!result || typeof result !== 'object') {
      throw new Error(`Couldn't confirm the payment. Payment ID: ${payment.razorpay_payment_id}`);
    }
  }
  const funded = result.success || (result.code === 'REFUNDED_TO_WALLET' && result.escrowFunded);
  if (!funded) {
    throw new Error(
      `${result.message || 'Payment verification failed.'} Payment ID: ${payment.razorpay_payment_id}`,
    );
  }
}
