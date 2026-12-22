import api from '@/config/axios'

/** The default text and the buyers with a purchase (G16, ADR 0009). */
export interface OrderMailPreviewDto {
  subject: string
  body: string
  recipients: { userId: number; firstName: string; lastName: string; amountCents: number }[]
}

export const orderMailApi = {
  async preview(deliveryId: number): Promise<OrderMailPreviewDto> {
    const { data } = await api.get<OrderMailPreviewDto>(`/delivery/${deliveryId}/invoice-mail`)
    return data
  },

  /** The e-mails leave after the answer: `recipients` is how many are on their way. */
  async send(
    deliveryId: number,
    mail: { subject: string; body: string; userIds: number[] },
  ): Promise<{ recipients: number }> {
    const { data } = await api.post<{ recipients: number }>(
      `/delivery/${deliveryId}/invoice-mail`,
      mail,
    )
    return data
  },
}
