// A likely HSN code (4 digits) from a product's name. The admin can set the right one on each product.
const RULES = {
  Tops: [[/hoodie|sweatshirt|sweater|pullover/i, '6110'], [/polo|henley/i, '6105'], [/t-?shirt|\btee\b/i, '6109'], [/shirt/i, '6205']],
  Bottoms: [[/jogger|track|sweatpant/i, '6103']],
};
const USUAL = { Tops: '6109', Bottoms: '6203' };
export const likelyHsn = ({ name = '', category }) => RULES[category]?.find(([words]) => words.test(name))?.[1] || USUAL[category];
