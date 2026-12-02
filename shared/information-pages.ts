/** Public page definitions shared by the browser and initial HTML renderer. */
export const informationPages = {
  "/return-policy": {
    title: "Returns & refunds",
    description:
      "How to ask for a return, report a damaged item and follow a refund.",
    field: "returnPolicy",
    fallback:
      "## Ask for help with an item\nContact our store team with your order number and a description of the issue. For damage, an incorrect item or missing contents, include photos if available.\n\n## Before sending a return\nContact us for return instructions before sending an item back. Product-specific eligibility, the return window, return shipping costs and refund timing must be confirmed with the store before purchasing.\n\n## Refund updates\nFor cancelled online orders, refund progress appears in your order details. A processing refund is not yet a confirmed refund. Contact support if you need help with its status.\n\nNothing on this page limits rights available under applicable consumer law.",
  },
  "/shipping-policy": {
    title: "Shipping & delivery",
    description:
      "Delivery charges, address details and where to find shipment updates.",
    field: "shippingPolicy",
    fallback:
      "## Delivery charges\nDelivery charges are calculated at checkout and included in the order total before you place your order.\n\n## Your delivery address\nCheck your phone number, address and PIN code carefully at checkout. Contact support promptly if you need to correct an address.\n\n## Dispatch and delivery\nContact the store before ordering to confirm delivery coverage and the estimated dispatch and delivery timeframe for your location.\n\n## Tracking your order\nOpen Track order and enter your order reference and checkout email to see your order status. A shipment reference appears when the store adds it. Contact support if a shipment is delayed or an item arrives damaged.",
  },
  "/privacy-policy": {
    title: "Privacy policy",
    description: "How order and contact information is used by the store.",
    field: "privacyPolicy",
    fallback:
      "## Information used by this store\nGuest checkout collects your name, email address, contact number, delivery address, selected products and payment status. No account or password is required. Contact forms collect your name, email address and message. Existing account records from the earlier account-based service remain protected.\n\n## Why this information is used\nOrder information is used to verify order access, process orders, arrange delivery, provide support and investigate payment or order issues. Messages are made available to the store team. If order email notifications are enabled, order information is sent to the configured store recipient through its email service.\n\n## Payments and service providers\nOnline payment details are handled by the payment provider. This application stores payment references and payment status, rather than card details. Relevant order details may be shared with service providers involved in processing payments, email notifications and delivery.\n\n## Cookies and device storage\nAn HttpOnly guest cookie lets this browser access the specific orders placed or verified here for up to 30 days. Use Forget orders on this browser to remove that access. Cart, wishlist and delivery preferences use browser storage. Clearing browser storage removes those preferences.\n\n## Questions and requests\nContact the store to ask about your personal information, request a correction or raise a deletion request. Some information may need to be retained for order records, dispute resolution or applicable legal requirements. Contact the store for its current retention details.\n\n## Updates\nThis page may be updated when store practices change. Review the current policy before sharing information.",
  },
  "/terms-and-conditions": {
    title: "Terms & conditions",
    description:
      "Information about using the store, placing orders, payments and customer support.",
    field: "termsPolicy",
    fallback:
      "## About these terms\nThese terms describe use of this online store and its ordering features. Read them together with the shipping, returns and privacy policies. Contact the store if any information you need before purchasing is missing.\n\n## Guest ordering\nProvide accurate contact and delivery information and keep your order reference private. No account or password is needed. Contact support if you believe someone has accessed your order without permission.\n\n## Products and prices\nRead the product description, included items, price and available stock before ordering. Prices are displayed in Indian rupees. The checkout total includes the displayed delivery charge. Items labelled as samples or demo previews are not offered for purchase.\n\n## Orders and payments\nAvailable payment methods are shown at checkout. An online payment is confirmed only after verification by the payment provider. You can view payment and fulfilment updates using Track order. Contact support if you believe a charge or order total is incorrect.\n\n## Cancellation, delivery and returns\nCancellation options depend on the order and payment status. Read the cancellation, shipping and return policies for the applicable process. Contact the store before ordering if eligibility, timeframes or costs have not been specified.\n\n## Acceptable use\nDo not misuse other customers’ order information, submit fraudulent orders, interfere with store operation or attempt unauthorised access to its systems.\n\n## Customer rights and assistance\nNothing in these terms excludes rights or remedies available under applicable consumer law. For order questions or complaints, contact the store with your order number and relevant details.",
  },
  "/cancellation-policy": {
    title: "Cancellation policy",
    description:
      "When an order can be cancelled and how online refund requests are handled.",
    field: "cancellationPolicy",
    fallback:
      "## Before dispatch\nOpen Track order, verify your order reference and checkout email, and choose the order. If cancellation is available, use Cancel order or Request cancellation and enter a reason.\n\n## Cash on delivery\nAn unshipped, unpaid cash-on-delivery order can be cancelled directly through its order details. Check that the order status changes to Cancelled.\n\n## Online payments\nAn online order sends a cancellation request to the store for review. A request alone does not confirm cancellation. The store checks the payment and, when cancelling, closes an unpaid payment session or initiates a refund for a captured payment.\n\n## Refund status\nProcessing and confirmed refunds are shown separately in order details. The time for a refund to reach your account depends on the payment provider and bank. Contact support if you need an update.\n\n## After dispatch\nShipped or delivered orders cannot be cancelled through the website. Contact support and consult the return policy for assistance.",
  },
  "/faq": {
    title: "Frequently asked questions",
    description:
      "Help with guest ordering, tracking, payments, delivery and returns.",
    field: "faqText",
    fallback:
      "## How do I place an order?\nChoose a product, use Add to cart or Buy now, then enter your contact and delivery information. No account or password is needed. Review your delivery details and the total before placing the order.\n\n## Where can I see my order?\nOpen Track order and use the full reference shown after checkout together with your checkout email. You can save the reference as a text file. Recent orders are also available on the browser used to place or verify them.\n\n## Which payment methods can I use?\nThe methods currently enabled by the store appear at checkout. If a method is labelled test mode, it is a test integration rather than a live payment option.\n\n## Can I cancel an order?\nOpen the order details to see whether cancellation is available. Online payments require review by the store. See the cancellation policy for the process.\n\n## How much is delivery?\nThe checkout shows the delivery charge and complete order total. Confirm delivery coverage and timeframes with the store if they are not listed.\n\n## How do I request a return?\nContact the store with your order number and the issue. Read the return policy and obtain instructions before sending an item back.\n\n## Can I install the store on my phone?\nUse Install app in the footer, or your browser’s Add to Home Screen option when supported. An internet connection is needed to shop and view orders.",
  },
} as const;
export function informationPage(path: string, settings: Record<string, any>) {
  const definition = informationPages[path as keyof typeof informationPages];
  if (!definition) return null;
  const saved = String(settings[definition.field] || "");
  const legacyPlaceholders = [
    "Delivery estimates and shipping details will be published with our first collection.",
    "Please contact us before returning an item. Our full return policy will be available before our first collection launches.",
  ];
  const text =
    !saved.trim() || legacyPlaceholders.includes(saved)
      ? definition.fallback
      : saved;
  const sections: { title: string; paragraphs: string[] }[] = [];
  for (const block of text.split(/\n\s*\n/).filter(Boolean)) {
    const lines = block.trim().split("\n");
    if (lines[0].startsWith("## ")) {
      sections.push({
        title: lines.shift()!.slice(3),
        paragraphs: lines.length ? [lines.join("\n")] : [],
      });
    } else {
      if (!sections.length) sections.push({ title: "", paragraphs: [] });
      sections[sections.length - 1].paragraphs.push(block.trim());
    }
  }
  return { ...definition, text, sections };
}
