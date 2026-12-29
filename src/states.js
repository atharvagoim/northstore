// Indian states and union territories with their GST state codes.
export const STATES = {
  'Andaman and Nicobar Islands': '35', 'Andhra Pradesh': '37', 'Arunachal Pradesh': '12', Assam: '18', Bihar: '10', Chandigarh: '04', Chhattisgarh: '22',
  'Dadra and Nagar Haveli and Daman and Diu': '26', Delhi: '07', Goa: '30', Gujarat: '24', Haryana: '06', 'Himachal Pradesh': '02', 'Jammu and Kashmir': '01',
  Jharkhand: '20', Karnataka: '29', Kerala: '32', Ladakh: '38', Lakshadweep: '31', 'Madhya Pradesh': '23', Maharashtra: '27', Manipur: '14', Meghalaya: '17',
  Mizoram: '15', Nagaland: '13', Odisha: '21', Puducherry: '34', Punjab: '03', Rajasthan: '08', Sikkim: '11', 'Tamil Nadu': '33', Telangana: '36', Tripura: '16',
  'Uttar Pradesh': '09', Uttarakhand: '05', 'West Bengal': '19',
};
const plain = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');
const OTHER_NAMES = { orissa: 'Odisha', pondicherry: 'Puducherry', uttaranchal: 'Uttarakhand', newdelhi: 'Delhi', nctofdelhi: 'Delhi', tamilnadu: 'Tamil Nadu' };
const byPlain = new Map(Object.keys(STATES).map((name) => [plain(name), name]));

// "maharashtra" gives "Maharashtra"; anything that is not a state gives null.
export const stateName = (text) => byPlain.get(plain(text)) || OTHER_NAMES[plain(text)] || null;
