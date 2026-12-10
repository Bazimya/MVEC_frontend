// A product's specification fields, built from the category's template (the
// server's resolved form). Nothing here knows about phones or shoes: each field
// is drawn from its input type. The server checks every value again.
//
// value: { slug: value } in the server's shape (see productSpec.service):
//   MEASUREMENT { value, unit }, DIMENSIONS { length, width, height, unit },
//   RANGE { min, max }, MULTI_SELECT [..], BOOLEAN true/false.

function Field({ field, value, onChange }) {
  const f = field;
  const units = f.units || [];
  switch (f.inputType) {
    case 'TEXTAREA':
      return <textarea rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} maxLength={5000} />;
    case 'NUMBER':
      return <input type="number" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
    case 'SELECT':
      return <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>;
    case 'COLOR': {
      const custom = value && !f.options.includes(value);
      return <div className="spec-inline">
        <select value={custom ? '__code' : value ?? ''} onChange={(e) => onChange(e.target.value === '__code' ? '#000000' : e.target.value)}>
          <option value="">Choose…</option>
          {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
          <option value="__code">Other colour…</option>
        </select>
        {custom && <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${f.name} code`} />}
      </div>;
    }
    case 'MULTI_SELECT': {
      const list = Array.isArray(value) ? value : [];
      return <div className="spec-chips" role="group" aria-label={f.name}>
        {f.options.map((o) => <label key={o} className={list.includes(o) ? 'on' : ''}>
          <input type="checkbox" checked={list.includes(o)} onChange={(e) => onChange(e.target.checked ? [...list, o] : list.filter((x) => x !== o))} />{o}
        </label>)}
      </div>;
    }
    case 'BOOLEAN':
      return <select value={value === true ? 'yes' : value === false ? 'no' : ''} onChange={(e) => onChange(e.target.value === '' ? '' : e.target.value === 'yes')}>
        <option value="">—</option><option value="yes">Yes</option><option value="no">No</option>
      </select>;
    case 'DATE':
      return <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'MEASUREMENT': {
      const v = value && typeof value === 'object' ? value : { value: '', unit: units[0] || '' };
      return <div className="spec-inline">
        <input type="number" min="0" step="any" value={v.value ?? ''} onChange={(e) => onChange({ ...v, value: e.target.value === '' ? '' : Number(e.target.value) })} aria-label={f.name} />
        {units.length > 1 ? <select value={v.unit || units[0]} onChange={(e) => onChange({ ...v, unit: e.target.value })} aria-label={`${f.name} unit`}>{units.map((u) => <option key={u}>{u}</option>)}</select> : <span className="spec-unit">{units[0]}</span>}
      </div>;
    }
    case 'DIMENSIONS': {
      const v = value && typeof value === 'object' ? value : { unit: units[0] || '' };
      const num = (k) => <input type="number" min="0" step="any" placeholder={k[0].toUpperCase() + k.slice(1)} aria-label={k} value={v[k] ?? ''} onChange={(e) => onChange({ ...v, [k]: e.target.value === '' ? '' : Number(e.target.value) })} />;
      return <div className="spec-inline">{num('length')}<span>×</span>{num('width')}<span>×</span>{num('height')}
        {units.length > 1 ? <select value={v.unit || units[0]} onChange={(e) => onChange({ ...v, unit: e.target.value })} aria-label="unit">{units.map((u) => <option key={u}>{u}</option>)}</select> : <span className="spec-unit">{units[0]}</span>}
      </div>;
    }
    case 'RANGE': {
      const v = value && typeof value === 'object' ? value : {};
      return <div className="spec-inline">
        <input type="number" step="any" placeholder="From" aria-label="From" value={v.min ?? ''} onChange={(e) => onChange({ ...v, min: e.target.value === '' ? '' : Number(e.target.value) })} />
        <span>to</span>
        <input type="number" step="any" placeholder="To" aria-label="To" value={v.max ?? ''} onChange={(e) => onChange({ ...v, max: e.target.value === '' ? '' : Number(e.target.value) })} />
      </div>;
    }
    default:
      return <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} maxLength={255} />;
  }
}

export default function SpecForm({ fields = [], value = {}, onChange, errors = {}, preview = false }) {
  if (!fields.length) return <p className="tiny">This category has no specification fields yet.</p>;
  const set = (slug, v) => onChange?.({ ...value, [slug]: v });
  return <div className="spec-form">
    {fields.map((f) => <label key={f.slug} className={`field${['TEXTAREA', 'MULTI_SELECT', 'DIMENSIONS'].includes(f.inputType) ? ' wide' : ''}${errors[f.slug] ? ' has-error' : ''}`}>
      <span>{f.name}{f.required ? ' *' : ''}</span>
      <fieldset disabled={preview} className="spec-field"><Field field={f} value={value?.[f.slug]} onChange={(v) => set(f.slug, v)} /></fieldset>
      {f.description && <small className="tiny">{f.description}</small>}
      {errors[f.slug] && <small className="field-error">{errors[f.slug]}</small>}
    </label>)}
  </div>;
}
