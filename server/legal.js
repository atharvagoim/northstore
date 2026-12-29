import { FREE_SHIPPING_FROM, SHIPPING_FEE } from './pricing.js';

// Both pages show a "draft" notice until every detail below is in .env and the owner sets
// POLICIES_APPROVED=yes, which means the text has been reviewed (by a lawyer, ideally).
const NEEDED = ['STORE_LEGAL_NAME', 'STORE_ADDRESS', 'SUPPORT_EMAIL', 'GRIEVANCE_OFFICER'];
export const isDraft = () => process.env.POLICIES_APPROVED !== 'yes' || NEEDED.some((name) => !process.env[name]);
const UPDATED = '30 December 2026'; // change this whenever the text changes

const rupees = (paise) => `₹${paise / 100}`;
const detail = (name, label) => process.env[name] || `[${label} to be added]`;

// Each section is { title, text } and/or { title, list }.
function privacy() {
  const owner = detail('STORE_LEGAL_NAME', 'legal business name');
  const email = detail('SUPPORT_EMAIL', 'contact email');
  return { title: 'Privacy policy', sections: [
    { title: 'Who we are', text: `Northstore is run by ${owner}, ${detail('STORE_ADDRESS', 'business address')}. We decide how your personal data is used on this website. You can reach us at ${email}.` },
    { title: 'What we collect', list: [
      'Account: your name, email address and password. The password is stored only in scrambled (hashed) form, so we cannot read it.',
      'Orders: your name, email, phone number, delivery address, the items you bought, and the payment and delivery status.',
      'Favourites and cart: the products you save or add to your cart, if you are signed in.',
      'Reviews: your rating and comment. Your first name is shown publicly next to them.',
      'Support chat: the messages you type.',
      'Technical data: your IP address, kept in scrambled form for up to 15 minutes to limit repeated requests and prevent abuse.',
    ] },
    { title: 'Why we use it', list: [
      'To create your account and keep you signed in.',
      'To take payment, deliver your order, and handle cancellations, returns and refunds.',
      'To remember your favourites and cart on any device you sign in from.',
      'To answer your questions and show product reviews.',
      'To keep the website secure and meet our legal, tax and accounting duties.',
    ] },
    { title: 'What we do not do', text: 'We do not sell your personal data. This website has no advertising or analytics trackers. We never see or store your card, UPI or bank login details.' },
    { title: 'Who we share it with', list: [
      'Razorpay, if you pay online: your name, email, phone number and the order amount. You enter your payment details with Razorpay, not with us.',
      'Groq, if you use the support chat: your messages, so that its AI can write a reply. Please do not type passwords, payment details or other sensitive information.',
      'ImageKit, which delivers some of our pictures: it receives your IP address and browser details when a picture loads.',
      'Our website hosting and database providers, which store the data for us.',
      'Our email provider, if we send you order or password emails: your name, email address and the content of the email.',
      'Delivery companies: the name, address and phone number needed to deliver your order.',
      'Government or law enforcement bodies, when the law requires it.',
    ] },
    { title: 'Data outside India', text: 'Some of these companies may process data outside India. When they do, we follow the rules that Indian law sets for such transfers.' },
    { title: 'Cookies and browser storage', text: 'We use one essential cookie, which keeps you signed in for up to 7 days. Your browser also stores your cart and favourites while you are signed out, your last PIN code, discount code and whether you have closed the sign-up window. This stays on your device and you can clear it in your browser settings. Razorpay may use its own cookies when you pay online.' },
    { title: 'How long we keep it', text: 'We keep your account details until you ask us to delete your account. We keep order and invoice records for as long as tax and other laws require. We do not save support chats, although Groq handles them under its own policy.' },
    { title: 'Your choices and rights', text: `You can ask us for a copy of your personal data, ask us to correct or delete it, or withdraw your consent. Email ${email} from the address on your account. We may need to keep some records, such as invoices, where the law requires it. You can edit or delete your own reviews on the product page. If we do not resolve your concern, you may be able to complain to the Data Protection Board of India.` },
    { title: 'Children', text: 'This website is for people aged 18 or over. If you believe a child has given us personal data, tell us and we will delete it.' },
    { title: 'Security', text: 'We limit who can see customer data and use technical measures to protect it. No website is completely secure. If a data breach affects you, we will tell you as the law requires.' },
    { title: 'Changes', text: 'If we change this policy, we will post the new version here with a new date.' },
    grievance('privacy concerns and complaints'),
  ] };
}

function terms() {
  const owner = detail('STORE_LEGAL_NAME', 'legal business name');
  return { title: 'Terms and conditions', sections: [
    { title: 'About these terms', text: `These terms apply when you use this website or buy from Northstore, which is run by ${owner}, ${detail('STORE_ADDRESS', 'business address')}. Please read them before you order.` },
    { title: 'Your account', text: 'You must be 18 or over and need an account to order. Give correct details, keep your password private, and tell us if you think someone else has used your account.' },
    { title: 'Products', text: 'We try to describe and picture products accurately, but colours can look different on your screen. Stock is limited, and you can order at most 10 of the same product and size at a time.' },
    { title: 'Prices and offers', text: `Prices are in Indian rupees and include taxes. Shipping costs ${rupees(SHIPPING_FEE)} and is free when your order comes to ${rupees(FREE_SHIPPING_FROM)} or more after discounts. You see the full total before you place the order. You can use one discount code per order.` },
    { title: 'Orders', text: 'Your order is your offer to buy. We accept it when its status changes to "confirmed". If we cannot accept it, for example because an item is unavailable or its price was clearly wrong, we will cancel it and refund anything you have paid.' },
    { title: 'Payment', text: 'You can pay by cash on delivery, or online through Razorpay when that option is shown. If an online order is not paid within 30 minutes, it is cancelled and the items go back on sale.' },
    { title: 'Delivery', text: 'We deliver within India from Mumbai. The dates shown on product pages are estimates. If your order is much later than estimated, contact us and we will help.' },
    { title: 'Cancellations, returns and refunds', text: 'You can cancel an order in My orders while its status is "placed". After that, contact us. Our Returns and refunds page explains when you can return or exchange items and how refunds are made. It forms part of these terms.' },
    { title: 'Reviews', text: 'You can review products that have been delivered to you. Reviews must be honest, lawful and your own work. We may remove reviews that are abusive, misleading or unrelated to the product. By posting a review, you allow us to show it on this website.' },
    { title: 'Support chat', text: 'The support chat uses AI and can make mistakes. If it says something different from these terms or our Returns and refunds page, the written pages apply. Contact us if you are unsure.' },
    { title: 'Using the website', text: 'Do not misuse the website, for example by trying to break its security, copying it in bulk, or placing false orders. The Northstore name, text and pictures belong to us or our licensors.' },
    { title: 'Our responsibility', text: 'Nothing in these terms takes away your rights under the Consumer Protection Act, 2019 or any other law. Apart from those rights, we are not responsible for losses that neither of us could reasonably have expected, or for delays caused by events outside our control.' },
    { title: 'Law and disputes', text: 'Indian law applies to these terms. Please contact us first so we can try to put things right. The courts in Mumbai can hear disputes, but you can still use any consumer commission or court that the law allows you to choose.' },
    { title: 'Changes', text: 'If we change these terms, we will post the new version here with a new date. The terms shown when you placed an order apply to that order.' },
    grievance('complaints'),
  ] };
}

function grievance(about) {
  const phone = process.env.STORE_PHONE ? ` or call ${process.env.STORE_PHONE}` : '';
  return { title: 'Grievance officer', text: `For ${about}, contact ${detail('GRIEVANCE_OFFICER', 'name and designation')}: email ${detail('SUPPORT_EMAIL', 'contact email')}${phone}. We will acknowledge your complaint within 48 hours and aim to resolve it within one month.` };
}

const PAGES = { privacy, terms };
export const legalPage = (name) => (Object.hasOwn(PAGES, name) ? { ...PAGES[name](), draft: isDraft(), updated: UPDATED } : null);
