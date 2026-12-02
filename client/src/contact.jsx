// Contact page (loaded when opened).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShopDetails } from './business-basics.jsx';
import { FAQs } from './business.jsx';
import { tr } from './language.jsx';
import api, { errMsg } from './api';
import { useAuth } from './context';
import { SHOP } from './config';
import Icon from './icons';
import { WhatsAppIcon as WhatsAppMark } from './price.jsx';
export default function Contact() {
  const { user } = useAuth();
  const blank = () => ({ name: user?.name || '', contact: user?.phone || user?.email || '', message: '' });
  const [f, setF] = useState(blank),
    [st, setSt] = useState('');
  // The account check now runs in the background, so fill in the name once it is known.
  useEffect(() => { if (user) setF(current => current.name || current.contact ? current : blank()); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async e => {
    e.preventDefault();
    try {
      await api.post('/contact', f);
      setSt('ok');
      setF(blank());
    } catch (x) {
      setSt(errMsg(x));
    }
  };
  return <><div className="page-heading"><span className="eyebrow">{tr('LET’S TALK GROWING')}</span><h1>{tr('Contact us')}</h1><p>{tr('Visit, call or send us a message. We’re here to help.')}</p></div>
    <div className="contact-layout"><section className="contact-info"><h2>{tr(SHOP.name)}</h2><div className="contact-quick"><a className="contact-quick-whatsapp" href={`https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(tr("Hello") + " " + SHOP.name)}`} target="_blank" rel="noreferrer"><WhatsAppMark /><span><b>{tr("Chat on WhatsApp")}</b><small>{tr("Quick answers about products and orders")}</small></span></a><a className="contact-quick-call" href={"tel:" + SHOP.phone.replace(/\s/g, "")}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z" /></svg><span><b>{tr("Call the shop")}</b><small>{SHOP.phone}</small></span></a></div><ShopDetails /><a className="btn" href={SHOP.mapsUrl} target="_blank" rel="noreferrer">{tr('Get directions')}</a><iframe className="contact-map" title={tr('Shop location')} loading="lazy" src={`https://maps.google.com/maps?q=${SHOP.lat},${SHOP.lng}&z=16&output=embed`} /></section>
    {!user ? <div className="box narrow guest-contact-note"><h2>{tr('Send us a message')}</h2><p>{tr('Sign in to send us a message, or reach us on WhatsApp or phone.')}</p><Link className="btn" to="/login" state={{ from: '/contact' }}>{tr('Sign in')}<Icon name="arrow" size={18} /></Link></div> : <form className="box narrow" onSubmit={send}><h2>{tr('Send us a message')}</h2>
      <label>{tr("Name")}<input required value={f.name} onChange={e => setF({
        ...f,
        name: e.target.value
      })} /></label>
      <label>{tr("Phone or email")}<input required autoComplete="tel" inputMode="text" placeholder="+91 98765 43210" value={f.contact} onChange={e => setF({
        ...f,
        contact: e.target.value
      })} /><small className="muted">{tr("We will reply by phone, WhatsApp or email.")}</small></label>
      <label>{tr("Message")}<textarea required rows="4" value={f.message} onChange={e => setF({
        ...f,
        message: e.target.value
      })} /></label>
      {tr(st === 'ok' ? <p className="ok">{tr("Message sent. We will get back to you.")}</p> : st && <p className="err">{tr(st)}</p>)}<button>{tr("Send")}</button></form>}</div><FAQs /></>;
}
