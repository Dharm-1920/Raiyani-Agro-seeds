// Grey placeholder shapes shown while a page or list loads, instead of a blank screen.
import { tr } from './language.jsx';

export function CardGridSkeleton({ count = 8 }) {
  return <div className="grid" aria-busy="true" aria-label={tr('Loading products')}>
    {Array.from({ length: count }, (_, n) => <div key={n} className="sk-card" aria-hidden="true"><span className="sk sk-img" /><span className="sk sk-line" /><span className="sk sk-line short" /><span className="sk sk-btn" /></div>)}
  </div>;
}
export function PageSkeleton() {
  return <div className="sk-page" aria-busy="true" aria-label={tr('Loading…')}>
    <span className="sk sk-title" /><span className="sk sk-line" /><span className="sk sk-line short" />
    <div className="sk-block-row"><span className="sk sk-block" /><span className="sk sk-block" /></div>
  </div>;
}
export function ListSkeleton({ rows = 4 }) {
  return <div className="sk-list" aria-busy="true" aria-label={tr('Loading…')}>{Array.from({ length: rows }, (_, n) => <span key={n} className="sk sk-row" />)}</div>;
}
