// Shop address block used in the footer and on several pages. Kept small and separate so the
// main bundle does not need the larger About/Story pages.
import { SHOP } from './config';
import { tr } from './language.jsx';
import Icon from './icons';

export function ShopDetails() {
  return <address className="shop-details">
    <p><Icon name="pin" size={19} /><span>{tr(SHOP.address)}</span></p>
    <a href={'tel:' + SHOP.phone.replace(/\s/g, '')}>{SHOP.phone}</a>
    <a href={'mailto:' + SHOP.email}>{SHOP.email}</a>
    <p>{tr(SHOP.hours)}</p>
  </address>;
}
