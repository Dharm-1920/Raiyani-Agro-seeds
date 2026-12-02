import { tr, useLanguage } from './language.jsx';
import Icon from './icons.jsx';
import { CROPS } from './crops.js';
import './product-fields.css';

const UNITS = ['pack', 'kg', 'g', 'litre', 'ml', 'bag', 'bottle', 'packet', 'piece'];
const number = value => value === '' || value === null || value === undefined ? null : Number(value);
/** Checks the price fields before saving (numbers only, price not above MRP). Returns an English message or ''. */
export function productFormError(form) {
  const price = number(form.price), mrp = number(form.mrp);
  if (price !== null && (!Number.isFinite(price) || price < 0)) return 'Price must be a number of 0 or more.';
  if (mrp !== null && (!Number.isFinite(mrp) || mrp < 0)) return 'MRP must be a number of 0 or more.';
  if (price > 0 && mrp > 0 && price > mrp) return 'Price cannot be more than the MRP.';
  if (form.priceVisible && !(price > 0)) return 'Enter a price before showing it online.';
  return '';
}

// Name, category, brand and stock; pack size and price (shown online only when ticked); and the crops it is for.
export default function ProductFields({ form, setForm, categoryField, brands = [] }) {
  const { language } = useLanguage();
  const change = (key, value) => setForm(current => ({ ...current, [key]: value, ...(key === 'name' ? { nameGu: '' } : {}), ...(key === 'unit' ? { unitGu: '' } : {}) }));
  const toggleCrop = key => setForm(current => { const list = current.crops || []; return { ...current, crops: list.includes(key) ? list.filter(k => k !== key) : [...list, key] }; });
  const priceProblem = productFormError(form);
  const price = number(form.price), mrp = number(form.mrp);
  const off = price > 0 && mrp > price ? Math.round((1 - price / mrp) * 100) : 0;
  return <div className="product-fields">
    <section className="product-form-section" aria-labelledby="product-information-title">
      <div className="product-form-section-head"><span><Icon name="leaf" size={21} /></span><div><h4 id="product-information-title">{tr('Product information')}</h4><p>{tr('Name, category and stock for your shop.')}</p></div></div>
      <div className="product-fields-grid">
        <div className="product-detail-field"><label htmlFor="product-name">{tr('Product name')}</label><input id="product-name" required value={form.name} placeholder={tr('e.g. Cotton seeds')} onChange={event => change('name', event.target.value)} /></div>
        {categoryField}
        <div className="product-detail-field"><label htmlFor="product-brand">{tr('Brand / company')}</label><input id="product-brand" list="product-brand-list" maxLength={80} value={form.brand} placeholder={tr('e.g. Syngenta')} onChange={event => change('brand', event.target.value)} /><datalist id="product-brand-list">{brands.map(brand => <option key={brand} value={brand} />)}</datalist></div>
        <div className="product-detail-field">
          <label htmlFor="product-stock">{tr('Stock quantity')}</label>
          <div className="product-number-input">
            <span aria-hidden="true"><Icon name="bag" size={19} /></span>
            <input id="product-stock" type="number" inputMode="numeric" min="0" step="1" required placeholder="0" value={form.stock} onChange={event => change('stock', event.target.value)} aria-describedby="product-stock-help" />
          </div>
          <small id="product-stock-help">{tr('Number of units available to sell.')} {tr('5 or less shows "Low stock"; 0 shows "Out of stock".')}</small>
        </div>
      </div>
    </section>
    <section className="product-form-section" aria-labelledby="product-price-title">
      <div className="product-form-section-head"><span><Icon name="cash" size={21} /></span><div><h4 id="product-price-title">{tr('Pack size and price')}</h4><p>{tr('Optional. Without a price, customers see "Price on request".')}</p></div></div>
      <div className="product-fields-grid">
        <div className="product-detail-field"><label htmlFor="product-pack">{tr('Pack size')}</label><input id="product-pack" maxLength={40} value={form.packSize} placeholder={tr('e.g. 5 kg, 250 ml')} onChange={event => change('packSize', event.target.value)} /></div>
        <div className="product-detail-field"><label htmlFor="product-unit">{tr('Unit')}</label><input id="product-unit" list="product-unit-list" maxLength={30} value={form.unit} onChange={event => change('unit', event.target.value)} /><datalist id="product-unit-list">{UNITS.map(unit => <option key={unit} value={unit} />)}</datalist></div>
        <div className="product-detail-field"><label htmlFor="product-price">{tr('Selling price (₹)')}</label><input id="product-price" type="number" inputMode="decimal" min="0" step="0.01" value={form.price} placeholder="0" aria-invalid={Boolean(priceProblem) || undefined} onChange={event => change('price', event.target.value)} /></div>
        <div className="product-detail-field"><label htmlFor="product-mrp">{tr('MRP (₹)')}</label><input id="product-mrp" type="number" inputMode="decimal" min="0" step="0.01" value={form.mrp} placeholder={tr('Optional')} aria-invalid={Boolean(priceProblem) || undefined} onChange={event => change('mrp', event.target.value)} />{off > 0 && <small>{language === 'gu' ? `ગ્રાહકને ${off}% ઓછું દેખાશે` : `Customers will see ${off}% off`}</small>}</div>
      </div>
      <label className="product-price-visible"><input type="checkbox" checked={Boolean(form.priceVisible)} onChange={event => change('priceVisible', event.target.checked)} /><span><b>{tr('Show price online')}</b><small>{tr('When off, the price is used only for counter bills and customers see "Price on request" (ભાવ પૂછો).')}</small></span></label>
      {priceProblem && <p className="err" role="alert">{tr(priceProblem)}</p>}
    </section>
    <section className="product-form-section" aria-labelledby="product-crops-title">
      <div className="product-form-section-head"><span><Icon name="sun" size={21} /></span><div><h4 id="product-crops-title">{tr('Crops')}</h4><p>{tr('Which crops is it for? Used by the shop crop filter and blog.')}</p></div></div>
      <div className="product-crop-choices" role="group" aria-label={tr('Crops')}>{CROPS.map(crop => <button type="button" key={crop.key} aria-pressed={(form.crops || []).includes(crop.key)} className={(form.crops || []).includes(crop.key) ? 'selected' : ''} onClick={() => toggleCrop(crop.key)}>{language === 'gu' ? crop.gu : crop.en}</button>)}</div>
    </section>
  </div>;
}
