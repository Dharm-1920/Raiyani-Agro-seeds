// Admin → Blog: create, edit, publish/unpublish and delete farmer posts (English + Gujarati).
// Every request goes to /api/admin/blog, which the server allows for administrators only.
import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from './api';
import { tr, useLanguage } from './language.jsx';
import Icon from './icons';
import AdminTable from './admin-table';
import { ListSkeleton } from './skeletons.jsx';
import { BLOG_CATEGORIES, CROPS, blogCategoryLabel } from './crops.js';
import { shrinkPhoto } from './photo-tools.js';
import { clearCache } from './data-cache.js';
import './admin-blog.css';

const blank = { title: '', titleGu: '', slug: '', excerpt: '', excerptGu: '', content: '', contentGu: '', coverImage: '', category: 'crop-guide', crops: [], status: 'draft', publishedAt: '' };
// The publish date as the shop's own calendar day (India time), not UTC.
const dateInput = value => { if (!value) return ''; const d = new Date(value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function AdminBlog() {
  const { language } = useLanguage();
  const [list, setList] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(null); // null = list, {} = form
  const load = () => api.get('/admin/blog').then(r => setList(r.data.items)).catch(e => setError(errMsg(e)));
  useEffect(() => { load(); }, []);
  const open = async post => {
    setError(''); setNotice('');
    if (!post) return setEditing({ ...blank });
    setBusy(post._id);
    try { const { data } = await api.get('/admin/blog/' + post._id); setEditing({ ...blank, ...data, publishedAt: dateInput(data.publishedAt) }); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(''); }
  };
  const setStatus = async (post, status) => {
    setBusy(post._id); setError(''); setNotice('');
    try { await api.put('/admin/blog/' + post._id, { status }); setNotice(status === 'published' ? 'Post published. Customers can read it now.' : 'Post moved back to drafts.'); clearCache('/blog'); await load(); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(''); }
  };
  const remove = async post => {
    if (!confirm(tr('Delete this post? This cannot be undone.'))) return;
    setBusy(post._id); setError('');
    try { await api.delete('/admin/blog/' + post._id); setNotice('Post deleted.'); clearCache('/blog'); await load(); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(''); }
  };
  if (editing) return <BlogEditor post={editing} onCancel={() => setEditing(null)} onSaved={message => { setEditing(null); setNotice(message); clearCache('/blog'); load(); }} />;
  return <section className="admin-panel">
    <div className="admin-section-title"><h3>{tr('Blog posts')} {list && <span className="mini-badge">{list.length}</span>}</h3><button type="button" onClick={() => open(null)}><Icon name="spark" size={17} />{tr('New post')}</button></div>
    {error && <p className="err" role="alert">{tr(error)}</p>}
    {notice && <p className="ok" role="status">{tr(notice)}</p>}
    {!list ? <ListSkeleton rows={4} /> : !list.length ? <p className="admin-empty">{tr('No posts yet. Write your first farming tip.')}</p>
      : <AdminTable label="Blog posts" mobileCards minWidth={640}><thead><tr><th>{tr('Post')}</th><th>{tr('Status')}</th><th>{tr('Actions')}</th></tr></thead><tbody>{list.map(post => <tr key={post._id}>
        <td><b>{language === 'gu' && post.titleGu ? post.titleGu : post.title}</b><small>{blogCategoryLabel(post.category, language)} · /blog/{post.slug}{!post.titleGu && <> · <span className="admin-no-photo">{tr('Gujarati title missing')}</span></>}</small></td>
        <td><span className={'tag ' + (post.status === 'published' ? 'delivered' : 'placed')}>{tr(post.status === 'published' ? 'Published' : 'Draft')}</span>{post.publishedAt && <small>{new Date(post.publishedAt).toLocaleDateString(language === 'gu' ? 'gu-IN' : 'en-IN')}</small>}</td>
        <td><div className="admin-row-actions"><button type="button" className="link" disabled={Boolean(busy)} onClick={() => open(post)}>{tr('Edit')}</button>
          {post.status === 'published' ? <button type="button" className="link" disabled={Boolean(busy)} onClick={() => setStatus(post, 'draft')}>{tr('Unpublish')}</button> : <button type="button" className="link" disabled={Boolean(busy)} onClick={() => setStatus(post, 'published')}>{tr('Publish')}</button>}
          {post.status === 'published' && <a className="link" href={'/blog/' + post.slug} target="_blank" rel="noreferrer">{tr('View')} ↗</a>}
          <button type="button" className="link danger" disabled={Boolean(busy)} onClick={() => remove(post)}>{tr('Delete')}</button></div></td>
      </tr>)}</tbody></AdminTable>}
    <p className="muted">{tr('Starter posts were added as drafts. Read and correct them, then press Publish. Never add pesticide doses: ask readers to consult the shop expert.')}</p>
  </section>;
}

function BlogEditor({ post, onCancel, onSaved }) {
  const { language } = useLanguage();
  const [form, setForm] = useState(post), [tab, setTab] = useState('en'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const change = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const toggleCrop = key => setForm(current => ({ ...current, crops: current.crops.includes(key) ? current.crops.filter(k => k !== key) : [...current.crops, key] }));
  const uploadCover = async file => {
    if (!file) return;
    setBusy(true); setError('');
    try { const fd = new FormData(); fd.append('images', await shrinkPhoto(file)); const { data } = await api.post('/admin/blog/cover', fd); change('coverImage', data.url); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const save = async (event, status = form.status) => {
    event?.preventDefault();
    if (!form.title.trim()) return setError('Enter an English title.');
    setBusy(true); setError('');
    const body = { ...form, status, publishedAt: form.publishedAt || null };
    try {
      if (form._id) await api.put('/admin/blog/' + form._id, body); else await api.post('/admin/blog', body);
      onSaved(status === 'published' ? 'Post published. Customers can read it now.' : 'Draft saved.');
    } catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  const gu = tab === 'gu';
  return <form className="admin-panel blog-editor" onSubmit={save}>
    <div className="admin-section-title"><h3>{tr(form._id ? 'Edit post' : 'New post')}</h3><span className={'tag ' + (form.status === 'published' ? 'delivered' : 'placed')}>{tr(form.status === 'published' ? 'Published' : 'Draft')}</span></div>
    <fieldset disabled={busy}>
      <div className="blog-editor-grid">
        <label>{tr('Title (English)')}<input required maxLength={160} value={form.title} onChange={e => change('title', e.target.value)} /></label>
        <label>{tr('Title (Gujarati)')}<input lang="gu" maxLength={160} value={form.titleGu} onChange={e => change('titleGu', e.target.value)} /></label>
        <label>{tr('Web address')}<span className="blog-slug"><span>/blog/</span><input maxLength={100} value={form.slug} placeholder={tr('made from the English title')} onChange={e => change('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} /></span></label>
        <label>{tr('Category')}<select value={form.category} onChange={e => change('category', e.target.value)}>{BLOG_CATEGORIES.map(c => <option key={c.key} value={c.key}>{language === 'gu' ? c.gu : c.en}</option>)}</select></label>
        <label>{tr('Publish date')}<input type="date" value={form.publishedAt || ''} onChange={e => change('publishedAt', e.target.value)} /><small>{tr('Leave empty to use the day you publish.')}</small></label>
        <div className="blog-cover-field"><span>{tr('Cover photo')}</span>{form.coverImage ? <img src={form.coverImage} alt="" width="160" height="90" /> : <span className="blog-cover-empty"><Icon name="leaf" size={22} /></span>}
          <label className="secondary blog-cover-upload">{tr(form.coverImage ? 'Change photo' : 'Upload photo')}<input type="file" accept="image/*" onChange={e => uploadCover(e.target.files?.[0])} /></label>{form.coverImage && <button type="button" className="link danger" onClick={() => change('coverImage', '')}>{tr('Remove')}</button>}</div>
      </div>
      <fieldset className="blog-editor-crops"><legend>{tr('Crops')}</legend><div className="product-crop-choices">{CROPS.map(crop => <button type="button" key={crop.key} aria-pressed={form.crops.includes(crop.key)} className={form.crops.includes(crop.key) ? 'selected' : ''} onClick={() => toggleCrop(crop.key)}>{language === 'gu' ? crop.gu : crop.en}</button>)}</div><small>{tr('Related products for these crops are shown under the post.')}</small></fieldset>
      <div className="blog-lang-tabs" role="tablist"><button type="button" role="tab" aria-selected={!gu} className={!gu ? 'selected' : ''} onClick={() => setTab('en')}>English</button><button type="button" role="tab" aria-selected={gu} className={gu ? 'selected' : ''} onClick={() => setTab('gu')}>ગુજરાતી</button></div>
      <label>{tr(gu ? 'Short summary (Gujarati)' : 'Short summary (English)')}<textarea rows={2} maxLength={300} lang={gu ? 'gu' : 'en'} value={gu ? form.excerptGu : form.excerpt} onChange={e => change(gu ? 'excerptGu' : 'excerpt', e.target.value)} /><small>{tr('Shown on the blog list and in WhatsApp/Google previews.')}</small></label>
      <RichEditor key={tab} label={tr(gu ? 'Article (Gujarati)' : 'Article (English)')} lang={gu ? 'gu' : 'en'} value={gu ? form.contentGu : form.content} onChange={html => change(gu ? 'contentGu' : 'content', html)} />
      {error && <p className="err" role="alert">{tr(error)}</p>}
      <div className="editor-actions"><button type="submit">{tr(busy ? 'Saving…' : 'Save')}</button>{form.status !== 'published' && <button type="button" className="secondary" onClick={e => save(e, 'published')}>{tr('Save and publish')}</button>}{form.status === 'published' && <button type="button" className="secondary" onClick={e => save(e, 'draft')}>{tr('Move to drafts')}</button>}<button type="button" className="link" onClick={onCancel}>{tr('Cancel')}</button></div>
    </fieldset>
  </form>;
}

/** A small formatting editor: headings, bold, italic, lists and links. Pasted text is kept plain. */
function RichEditor({ value, onChange, label, lang }) {
  const box = useRef(null);
  useEffect(() => { if (box.current && box.current.innerHTML !== (value || '')) box.current.innerHTML = value || ''; }, [value]);
  const run = (command, argument) => { box.current?.focus(); document.execCommand(command, false, argument); onChange(box.current.innerHTML); };
  const link = () => { const url = prompt(tr('Link address (https://… or /shop?search=jeera)'), 'https://'); if (url) run('createLink', url.trim()); };
  const tools = [['B', 'Bold', () => run('bold')], ['I', 'Italic', () => run('italic')], ['H2', 'Heading', () => run('formatBlock', 'H2')], ['H3', 'Small heading', () => run('formatBlock', 'H3')], ['¶', 'Paragraph', () => run('formatBlock', 'P')], ['•', 'Bullet list', () => run('insertUnorderedList')], ['1.', 'Numbered list', () => run('insertOrderedList')], ['🔗', 'Add link', link], ['⨯', 'Clear formatting', () => run('removeFormat')]];
  return <div className="rich-editor">
    <span className="rich-editor-label" id={'rich-' + lang}>{label}</span>
    <div className="rich-editor-tools" role="toolbar" aria-label={tr('Formatting')}>{tools.map(([text, name, action]) => <button type="button" key={name} title={tr(name)} aria-label={tr(name)} onMouseDown={e => e.preventDefault()} onClick={action}>{text}</button>)}</div>
    <div ref={box} className="rich-editor-area blog-content" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={'rich-' + lang} lang={lang}
      onInput={e => onChange(e.currentTarget.innerHTML)}
      onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); onChange(box.current.innerHTML); }} />
  </div>;
}
