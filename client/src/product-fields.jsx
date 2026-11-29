import { tr } from './language.jsx';
import Icon from './icons.jsx';
import './product-fields.css';

// The shop is enquiry-only, so a product needs just its name, category and stock (photos are added below the form).
// Gujarati for the name and category is still generated automatically when the product is saved.
export default function ProductFields({ form, setForm, categoryField }) {
  const change = (key, value) => setForm(current => ({ ...current, [key]: value, ...(key === 'name' ? { nameGu: '' } : {}) }));
  return <div className="product-fields">
    <section className="product-form-section" aria-labelledby="product-information-title">
      <div className="product-form-section-head"><span><Icon name="leaf" size={21} /></span><div><h4 id="product-information-title">{tr('Product information')}</h4><p>{tr('Name, category and stock for your shop.')}</p></div></div>
      <div className="product-fields-grid">
        <div className="product-detail-field"><label htmlFor="product-name">{tr('Product name')}</label><input id="product-name" required value={form.name} placeholder={tr('e.g. Cotton seeds')} onChange={event => change('name', event.target.value)} /></div>
        {categoryField}
        <div className="product-detail-field">
          <label htmlFor="product-stock">{tr('Stock quantity')}</label>
          <div className="product-number-input">
            <span aria-hidden="true"><Icon name="bag" size={19} /></span>
            <input id="product-stock" type="number" inputMode="numeric" min="0" step="1" required placeholder="0" value={form.stock} onChange={event => change('stock', event.target.value)} aria-describedby="product-stock-help" />
          </div>
          <small id="product-stock-help">{tr('Number of units available to sell.')}</small>
        </div>
      </div>
    </section>
  </div>;
}
