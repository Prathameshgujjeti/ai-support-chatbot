/**
 * Sample business used by the public demo and `npm run db:seed:demo`.
 * Fictional content only: never put real customer data in a public demo.
 */
export const DEMO_BUSINESS = {
  name: "Acme Coffee Co.",
  welcomeMessage:
    "Hi! I'm the Acme Coffee assistant. Ask me about our coffee, shipping, returns or opening hours.",
};

export const DEMO_DOCUMENTS: { title: string; text: string }[] = [
  {
    title: "Acme FAQ",
    text: "Acme Coffee Co. sells freshly roasted whole bean and ground coffee. Our House Blend has notes of chocolate and caramel. We also offer a Single Origin Ethiopia and a Decaf Colombia. Oat milk and almond milk are available in our café at no extra charge. For allergen information, please contact support before ordering. Gift cards are available online in amounts from $10 to $100.",
  },
  {
    title: "Shipping policy",
    text: "We ship all coffee orders within 2 business days of purchase. Standard delivery takes 3 to 5 business days. Shipping is free on orders over $40; orders under $40 have a flat $5 shipping fee. You will receive a tracking link by email as soon as your order ships. We currently ship within the United States only.",
  },
  {
    title: "Returns and refunds",
    text: "Unopened coffee bags can be returned within 14 days of delivery for a full refund. Opened bags cannot be returned for hygiene reasons. If your order arrives damaged or you received the wrong item, we will replace it free of charge. To start a return, email support with your order number. Refunds are issued to the original payment method within 5 to 10 business days.",
  },
  {
    title: "Café opening hours",
    text: "Our café is at 123 Market Street. Opening hours: Monday to Friday 7am to 6pm, Saturday 8am to 5pm, and Sunday 9am to 3pm. Hours may differ on public holidays. Online orders can be placed at any time, day or night.",
  },
];
