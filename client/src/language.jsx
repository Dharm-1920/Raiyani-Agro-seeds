import { useSyncExternalStore } from 'react';
import gu from './gu.json';
import productUiGu from './product-ui-gu.json';
import notificationsGu from './notifications-gu.json';
import profileGu from './profile-gu.json';
import authGu from './auth-gu.json';
import purchaseGu from './purchase-gu.json';
import addressGu from './address-gu.json';
import shopUiGu from './shop-ui-gu.json';
// Words for the new shop filters, prices, blog and loading messages (and a few shared words from admin lists).
import featuresGu from './features-gu.json';
import { animatePage } from './motion';
import { ThemeSelector } from './theme-mode.jsx';
const key='raiyani-language';
// Admin-only word lists are loaded with the admin screens (admin-translations.js), not on customer pages.
const adminWords={adminUx:null,counterPos:null,accountBook:null,bookkeeping:null,counterBills:null,dailyRegister:null};
export function registerAdminTranslations(lists){Object.assign(adminWords,lists);}
// Likewise the long About/Story/Team/cover texts load with those pages (page-translations.js).
const pageWords={cover:null,wix:null,business:null};
export function registerPageTranslations(lists){Object.assign(pageWords,lists);}
const productTranslations = new Map();
export function registerProductTranslations(data) {
  if (!data || typeof data !== 'object') return;
  if (data.categoryTranslations) Object.entries(data.categoryTranslations).forEach(([source, translated]) => { if (translated) productTranslations.set(source, translated); });
  for (const field of ['name', 'description', 'category', 'unit']) {
    if (typeof data[field] === 'string' && data[field + 'Gu']) productTranslations.set(data[field], data[field + 'Gu']);
  }
  Object.values(data).forEach(value => { if (value && typeof value === 'object') registerProductTranslations(value); });
}
export function productText(product, field = 'name') {
  const source = product?.[field] || '';
  return language === 'gu' ? product?.[field + 'Gu'] || tr(source) : source;
}
let language='en';
try { if (localStorage.getItem(key)==='gu') language='gu'; } catch { /* Browser storage may be disabled. */ }
const listeners=new Set();
const subscribe=listener=>{listeners.add(listener);return ()=>listeners.delete(listener);};
const snapshot=()=>language;
function applyLanguage(){
  document.documentElement.lang=language; // Page titles are set per page in App.jsx.
  // The Android app shows phone notifications in the language chosen on the website.
  try { window.RaiyaniApp?.setLanguage?.(language); } catch { /* Not running inside the Android app. */ }
}
if(typeof document!=='undefined')applyLanguage();
export function setLanguage(value){
  if(!['en','gu'].includes(value) || value===language)return;
  language=value;
  try {localStorage.setItem(key,value);} catch { /* Keep the selection for this session. */ }
  applyLanguage();listeners.forEach(listener=>listener());
  animatePage({subtle:true});
}
export function useLanguage(){return {language:useSyncExternalStore(subscribe,snapshot,()=> 'en'),setLanguage};}
export function tr(text){
  if(typeof text!=='string')return text;
  if(language!=='gu')return ({'Remove product confirmation':'Remove \"{name}\" from your catalogue and shop? Existing order history will be kept.','Change role confirmation':"Change {name}'s role to {role}?",'Delete account confirmation':"Delete {name}'s account?"})[text] || text;
  const clean=text.trim(),translated=productTranslations.get(text) || productTranslations.get(clean) || shopUiGu[clean] || addressGu[clean] || adminWords.adminUx?.[clean] || adminWords.counterPos?.[clean] || adminWords.accountBook?.[clean] || adminWords.bookkeeping?.[clean] || adminWords.counterBills?.[clean] || purchaseGu[clean] || authGu[clean] || profileGu[clean] || notificationsGu[clean] || productUiGu[clean] || pageWords.cover?.[clean] || pageWords.wix?.[clean] || pageWords.business?.[clean] || gu[clean] || adminWords.dailyRegister?.[clean] || featuresGu[clean];
  if(translated)return text.slice(0,text.indexOf(clean))+translated+text.slice(text.indexOf(clean)+clean.length);
  if(clean.startsWith('Status for order '))return 'ઓર્ડરની સ્થિતિ '+clean.slice(17);
  for(const prefix of ['Cancel this order and restore its stock?','Cancel this order?','Complete cancellation and stock restoration?'])if(clean.startsWith(prefix+' '))return tr(prefix)+' '+tr(clean.slice(prefix.length+1));
  return text;
}
export function LanguageSelector(){
  const {language,setLanguage}=useLanguage();
  return <div className="language-selector language-switcher" role="group" aria-label="Language / ભાષા">
    <ThemeSelector />
    <svg className="language-globe" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/></svg>
    <div className={'language-toggle'+(language==='gu'?' is-gu':'')}><span className="language-toggle-thumb" aria-hidden="true"/><button type="button" lang="en" aria-pressed={language==='en'} onClick={()=>setLanguage('en')}>English</button><button type="button" lang="gu" aria-pressed={language==='gu'} onClick={()=>setLanguage('gu')}>ગુજરાતી</button></div>
  </div>;
}
export function Brand({large=false}){
  const {language}=useLanguage();
  return <span className={'shop-brand ras-brand'+(large?' shop-brand-large':'')}>
    <img className="ras-emblem" src="/assets/brand/ras-badge.webp" width="320" height="320" decoding="async" alt={language==='gu'?'રૈયાણી એગ્રો સીડ્સ લોગો':'Raiyani Agro Seeds logo'} />
    <span className="ras-wordmark"><strong>{language==='gu'?'રૈયાણી':'RAIYANI'}</strong><span>{language==='gu'?'એગ્રો સીડ્સ':'AGRO SEEDS'}</span><small>{language==='gu'?'કુદરત સાથે વિકાસ':'ROOTED IN NATURE'}</small></span>
  </span>;
}
