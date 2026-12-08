export interface PaymentsClient {
  refund(orderId: string, amountCents: number): Promise<void>;
}
