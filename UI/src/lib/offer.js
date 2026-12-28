// A timeout may follow a committed offer. Only a definite refusal should
// leave the editor ready to submit again. Older workers also return pending.
export async function sendOffer(api, payload) {
  try {
    const receipt = (await api.createPendingAction(payload))?.pending
    return Number.isSafeInteger(receipt?.id) && receipt.id > 0 &&
      receipt.type === payload.type && receipt.user_id === payload.recipient_user_id
  } catch (error) {
    if (error.status >= 400 && error.status < 500 && error.status !== 408) throw error
    return false
  }
}
