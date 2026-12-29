// An online order that is not paid within this time is cancelled and its stock goes back on sale.
export const PAY_WITHIN_MINUTES = 30;
export const payBy = (order) => new Date(new Date(order.createdAt).getTime() + PAY_WITHIN_MINUTES * 60e3);
