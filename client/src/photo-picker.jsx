// Product photo picker for the admin form: choose files, drag & drop them, or paste (Ctrl+V)
// a copied image or screenshot. Shows previews so each photo can be checked or removed before saving.
import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from './language.jsx';
import Icon from './icons';
import './photo-picker.css';

const imagesFrom = list => Array.from(list || []).filter(file => file && file.type.startsWith('image/'));
// Pasted screenshots are all called "image.png", so give each one a unique name.
const named = (file, index) => file.name && file.name !== 'image.png' ? file : new File([file], `pasted-${Date.now()}-${index + 1}.${(file.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: file.type });

export default function PhotoPicker({ files, setFiles, disabled = false, editing = false, existing = [], setExisting }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false), [message, setMessage] = useState('');
  const add = (list, how) => {
    const images = imagesFrom(list).map(named);
    if (!images.length) { setMessage(tr('That was not a photo. Use a JPG, PNG or WebP picture.')); return; }
    setFiles(current => [...current, ...images]);
    setMessage(tr(how === 'paste' ? 'Photo pasted.' : 'Photo added.'));
  };
  // Ctrl+V anywhere on the product page adds a copied image or screenshot.
  useEffect(() => {
    if (disabled) return;
    const paste = event => {
      const images = imagesFrom(event.clipboardData?.files);
      if (!images.length) return;
      event.preventDefault();
      add(images, 'paste');
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [disabled]);
  useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(''), 2500); return () => clearTimeout(timer); }, [message]);
  const previews = useMemo(() => files.map(file => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach(preview => URL.revokeObjectURL(preview.url)), [previews]);
  const drop = event => { event.preventDefault(); setDragging(false); if (!disabled) add(event.dataTransfer.files, 'drop'); };
  return <div className="photo-picker">
    <div className={'upload-area photo-drop' + (dragging ? ' is-dragging' : '')} role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled}
      onClick={() => !disabled && input.current?.click()}
      onKeyDown={event => { if (!disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); input.current?.click(); } }}
      onDragEnter={event => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={drop}>
      <Icon name="download" size={26} />
      <strong>{tr(dragging ? 'Drop photos here' : 'Product photos')}</strong>
      <small>{tr('Click to choose, drag photos here, or paste with Ctrl+V. Large photos are resized automatically.')}</small>
      <input ref={input} type="file" multiple accept="image/*" hidden disabled={disabled} onChange={event => { add(event.target.files, 'choose'); event.target.value = ''; }} />
    </div>
    <span className="photo-picker-status" role="status">{message}</span>
    {(existing.length > 0 || previews.length > 0) && <div className="photo-picker-list">
      {/* Photos the product already has (when editing), then the new ones waiting to be saved. */}
      {existing.map((url, index) => <figure key={url} className="is-saved">
        <img src={url} alt={`${tr('Saved photo')} ${index + 1}`} />
        {index === 0 && <span className="photo-picker-main">{tr('Main')}</span>}
        <button type="button" disabled={disabled} aria-label={tr('Remove saved photo') + ' ' + (index + 1)} title={tr('Remove photo')} onClick={() => setExisting?.(current => current.filter(item => item !== url))}><Icon name="close" size={14} /></button>
      </figure>)}
      {previews.map(({ file, url }, index) => <figure key={url} className="is-new">
        <img src={url} alt={file.name} />
        {existing.length === 0 && index === 0 && <span className="photo-picker-main">{tr('Main')}</span>}
        <span className="photo-picker-new">{tr('New')}</span>
        <button type="button" disabled={disabled} aria-label={tr('Remove photo') + ' ' + (index + 1)} title={tr('Remove photo')} onClick={() => setFiles(current => current.filter(item => item !== file))}><Icon name="close" size={14} /></button>
      </figure>)}
    </div>}
    {editing && <p className="muted">{tr('New photos are added to the saved photos. Use ✕ to remove a photo, then save.')}</p>}
  </div>;
}
