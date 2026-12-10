// Specification helpers shared by the product forms (components/catalog/SpecForm.jsx)
// and the variant editor. The server's productSpec.service is the real check.
export const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** True when a required field has no value. */
export const missingRequired = (fields, specs) => fields.filter((f) => f.required && blank(specs?.[f.slug]));

/** The values that still fit `fields` (used when the category changes). */
export const compatibleSpecs = (fields, specs = {}) => {
  const slugs = new Set(fields.map((f) => f.slug));
  return Object.fromEntries(Object.entries(specs || {}).filter(([k, v]) => slugs.has(k) && !blank(v)));
};

/** Drops empty values before saving. */
export const cleanSpecs = (specs = {}) => Object.fromEntries(Object.entries(specs).filter(([, v]) => {
  if (blank(v)) return false;
  if (typeof v === 'object' && !Array.isArray(v)) return Object.entries(v).some(([k, x]) => k !== 'unit' && x !== '' && x != null);
  return true;
}));


/** Variation attributes of a template ([] when it has none). */
export const variationFields = (fields = []) => fields.filter((f) => f.variation);

/** The template field a variant option name means ("Colour" → Color, "Size" → Available Sizes). */
export const fieldForOption = (fields, name) => {
  const aliases = { colour: 'color' };
  const k = aliases[String(name).toLowerCase()] || String(name).toLowerCase();
  return fields.find((f) => f.slug === k || f.name.toLowerCase() === k || f.slug.split('-').pop() === k || f.name.toLowerCase().split(' ').pop() === `${k}s`);
};

/** A field's short option name for the variant editor ("Available Sizes" → "Size"). */
export const optionName = (field) => (field.slug.endsWith('size') ? 'Size' : field.name);
