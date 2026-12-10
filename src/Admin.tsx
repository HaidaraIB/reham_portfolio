import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Download, ImagePlus, LayoutGrid, LogOut, Palette, Plus, Save, Trash2, UserRound, X } from 'lucide-react';
import { supabase } from './client';
import Loader, { LoadingScreen } from './components/Loader';
import ThemeToggle from './components/ThemeToggle';
import { ACCENTS, LINK_LABELS, LINKS, STORAGE_KEY, applyAccent, safeImage, safeUrl } from './data';
import type { Content, LinkKey, Project, Service } from './data';
import { useConfirm, useToast } from './feedback';
import { IMAGE_ACCEPT, MAX_UPLOAD_MB, deleteImages, imagesIn, isImageFile, uploadImage } from './upload';

/** A file picker that looks like a button. The input stays in the tab order, so keyboard users can open it. */
function UploadButton({ label, busy, multiple, onFiles }: { label: string; busy: boolean; multiple?: boolean; onFiles: (files: File[]) => void }) {
  return <label className="button secondary upload-button" aria-busy={busy}>
    <input type="file" className="visually-hidden" accept={IMAGE_ACCEPT} multiple={multiple} disabled={busy} onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onFiles(files); }}/>
    {busy ? <Loader/> : <ImagePlus size={17}/>}{busy ? 'Uploading…' : label}
  </label>;
}

export default function Admin({ content, onSave }: { content: Content; onSave: (content: Content) => void }) {
  const [draft, setDraft] = useState<Content>(structuredClone(content));
  const [tab, setTab] = useState<'profile' | 'projects' | 'style'>('profile');
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState<string | null>(null); const [dropTarget, setDropTarget] = useState<string | null>(null); const [signingOut, setSigningOut] = useState(false); const [error, setError] = useState('');
  const toast = useToast(); const confirm = useConfirm();
  const leaving = useRef(false);
  const uploaded = useRef<string[]>([]); // uploaded this session, so ones that are never published can be deleted
  const dirty = JSON.stringify(content) !== JSON.stringify(draft);
  const saveLabel = supabase ? 'Publish changes' : 'Save changes';
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data, error }) => { setSession(data.session); setAuthLoading(false); if (error) setError(error.message); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSession(session));
    return () => data.subscription.unsubscribe();
  }, []);
  // Browsers only allow their own prompt on reload or tab close. Links inside the app use the confirm dialog instead.
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (dirty && !leaving.current) e.preventDefault(); }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  useEffect(() => applyAccent(draft.accent), [draft.accent]);
  // A file dropped outside a drop zone would otherwise open in the tab and lose unsaved edits.
  useEffect(() => { const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }; addEventListener('dragover', stop); addEventListener('drop', stop); return () => { removeEventListener('dragover', stop); removeEventListener('drop', stop); }; }, []);
  function field(key: 'name' | 'role' | 'intro' | 'about' | 'email' | 'headline' | 'availability' | 'accent', value: string) { setDraft(d => ({ ...d, [key]: value })); }
  function linkField(key: LinkKey, value: string) { setDraft(d => ({ ...d, links: { ...d.links, [key]: value } })); }
  function serviceField(index: number, key: keyof Service, value: string) { setDraft(d => ({ ...d, services: d.services.map((s, i) => i === index ? { ...s, [key]: value } : s) })); }
  function projectField<K extends keyof Project>(id: string, key: K, value: Project[K]) { setDraft(d => ({ ...d, projects: d.projects.map(p => p.id === id ? { ...p, [key]: value } : p) })); }
  async function login(e: React.FormEvent) { e.preventDefault(); setBusy(true); setError(''); try { const { error } = await supabase!.auth.signInWithPassword({ email, password }); if (error) throw error; setPassword(''); toast.success('Signed in.'); } catch (e) { setError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.'); } finally { setBusy(false); } }
  async function signOut() {
    const confirmed = await confirm(dirty
      ? { title: 'Sign out and discard changes?', message: 'Your unsaved edits will be lost.', confirmLabel: 'Discard and sign out', cancelLabel: 'Keep editing', danger: true }
      : { title: 'Sign out?', message: 'You will need to sign in again to edit your portfolio.', confirmLabel: 'Sign out', cancelLabel: 'Stay signed in' });
    if (!confirmed) return;
    setSigningOut(true);
    try { await discardUploads(); const { error } = await supabase!.auth.signOut(); if (error) throw error; setDraft(structuredClone(content)); toast.success('Signed out.'); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Unable to sign out. Please try again.'); } finally { setSigningOut(false); }
  }
  async function leave(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!dirty || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); const { href } = e.currentTarget;
    if (await confirm({ title: 'Leave without saving?', message: 'Your unsaved edits will be lost.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', danger: true })) { leaving.current = true; await discardUploads(); location.href = href; }
  }
  // shortcut: uploads abandoned by closing the tab stay in the bucket, since the browser gives no time to delete them; they are rare and harmless
  async function discardUploads() {
    const keep = new Set(imagesIn(content.projects));
    await deleteImages(uploaded.current.filter(u => !keep.has(u))).catch(() => 0);
    uploaded.current = [];
  }
  async function deleteProject(project: Project) {
    const name = project.title || 'this project';
    if (!await confirm({ title: `Delete ${name}?`, message: `It leaves the portfolio, with its images, when you choose ${saveLabel}.`, confirmLabel: 'Delete project', cancelLabel: 'Keep project', danger: true })) return;
    setDraft(d => ({ ...d, projects: d.projects.filter(x => x.id !== project.id) }));
    toast.info(`${project.title || 'Project'} removed. ${saveLabel} to apply this.`);
  }
  function addProject() {
    setDraft(d => ({ ...d, projects: [...d.projects, { id: crypto.randomUUID(), title: 'New project', category: 'Branding', year: String(new Date().getFullYear()), description: '', url: '', visual: 'identity', image: '', imageAlt: '', gallery: [] }] }));
    toast.success('Project added. Fill in its details below.');
  }
  async function addImages(project: Project, slot: 'cover' | 'gallery', files: File[]) {
    setUploading(`${project.id}:${slot}`);
    let added = 0;
    try {
      for (const file of files) {
        const url = await uploadImage(file);
        uploaded.current.push(url);
        setDraft(d => ({ ...d, projects: d.projects.map(p => p.id !== project.id ? p : slot === 'cover' ? { ...p, image: url, imageAlt: '' } : { ...p, gallery: [...p.gallery, { src: url, alt: '' }] }) }));
        added++;
      }
      toast.success(slot === 'cover' ? `Cover uploaded. ${saveLabel} to show it.` : `${added === 1 ? 'Image' : `${added} images`} added. ${saveLabel} to show ${added === 1 ? 'it' : 'them'}.`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Upload failed. Please try again.';
      toast.error(added ? `${message} The ${added} before it ${added === 1 ? 'was' : 'were'} added.` : message);
    } finally { setUploading(null); }
  }
  function removeCover(project: Project) { setDraft(d => ({ ...d, projects: d.projects.map(p => p.id === project.id ? { ...p, image: '', imageAlt: '' } : p) })); }
  function setGallery(project: Project, update: (gallery: Project['gallery']) => Project['gallery']) { setDraft(d => ({ ...d, projects: d.projects.map(p => p.id === project.id ? { ...p, gallery: update(p.gallery) } : p) })); }
  function moveGalleryImage(project: Project, index: number, by: number) { setGallery(project, g => { const next = [...g]; next.splice(index + by, 0, ...next.splice(index, 1)); return next; }); }
  /** Drag-and-drop props for an image field. Only one file is taken for a cover. */
  function dropZone(project: Project, slot: 'cover' | 'gallery') {
    const key = `${project.id}:${slot}`;
    return {
      className: `wide media-field${dropTarget === key ? ' is-dropping' : ''}`,
      onDragOver: (e: React.DragEvent) => { if (uploading || !e.dataTransfer.types.includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropTarget(key); },
      onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null); },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault(); setDropTarget(null);
        if (uploading) return;
        const files = [...e.dataTransfer.files];
        if (!files.length) return;
        if (!files.some(isImageFile)) { toast.error('Drop JPEG, PNG, WebP, GIF, AVIF or HEIC images.'); return; }
        addImages(project, slot, slot === 'cover' ? files.filter(isImageFile).slice(0, 1) : files);
      },
    };
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const clean: Content = { ...draft, links: Object.fromEntries(LINKS.map(k => [k, draft.links[k].trim()])) as Content['links'] };
      const bad = (u: string) => u !== '' && !safeUrl(u), badImage = (u: string) => u !== '' && !safeImage(u);
      if (clean.projects.some(p => bad(p.url))) throw new Error('Project links must be valid HTTP or HTTPS URLs.');
      if (clean.projects.some(p => badImage(p.image) || p.gallery.some(g => badImage(g.src)))) throw new Error('One of the project images is invalid. Remove it and upload it again.');
      if (LINKS.some(k => bad(clean.links[k]))) throw new Error('Profile links must be valid HTTP or HTTPS URLs.');
      if (supabase) { const { error } = await supabase.from('portfolio').upsert({ id: 1, content: clean }); if (error) throw error; }
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      // Images the published content no longer uses, from the last publish or uploaded since, are deleted from storage.
      const keep = new Set(imagesIn(clean.projects));
      const stale = [...imagesIn(content.projects), ...uploaded.current].filter(u => !keep.has(u));
      uploaded.current = [];
      setDraft(clean); onSave(structuredClone(clean)); toast.success(supabase ? 'Published. Your portfolio is up to date.' : 'Saved in this browser. Open the portfolio to see your changes.');
      const failed = await deleteImages(stale).catch(() => stale.length);
      if (failed) toast.info(`${failed === 1 ? 'One old image' : `${failed} old images`} could not be removed from storage. Your portfolio is not affected; you can delete ${failed === 1 ? 'it' : 'them'} in Supabase Storage.`);
    } catch (e) { toast.error(e instanceof DOMException && e.name === 'QuotaExceededError' ? 'The images are too large to keep in this browser. Remove some, or connect Supabase to store them online.' : e instanceof Error ? e.message : 'Unable to save. Your edits are still here.'); } finally { setBusy(false); }
  }
  function download() { const link = document.createElement('a'); const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })); link.href = url; link.download = 'portfolio-content.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast.success('Exported portfolio-content.json.'); }
  if (authLoading) return <LoadingScreen label="Checking your session…"/>;
  if (supabase && !session) return <main className="login-page"><a className="wordmark" href={import.meta.env.BASE_URL}>reham<span>.</span></a><form className="login-form" onSubmit={login}><h1>Welcome back.</h1><p>Sign in to manage your work and profile.</p><label>Email<input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)}/></label><label>Password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}/></label>{error && <p role="alert" className="error-message">{error}</p>}<button className="button primary" disabled={busy} aria-busy={busy}>{busy && <Loader/>}{busy ? 'Signing in…' : 'Sign in'}</button><a href={import.meta.env.BASE_URL}>Back to portfolio</a></form></main>;
  return <div className="admin-shell"><aside className="admin-sidebar"><a className="wordmark" href={import.meta.env.BASE_URL} onClick={leave}>{draft.name.toLowerCase()}<span>.</span></a><p className="studio-label">Portfolio studio</p><nav aria-label="Editor sections"><button aria-current={tab === 'profile' ? 'page' : undefined} onClick={() => setTab('profile')}><UserRound size={18}/> Profile & hero</button><button aria-current={tab === 'projects' ? 'page' : undefined} onClick={() => setTab('projects')}><LayoutGrid size={18}/> Projects <span>{draft.projects.length}</span></button><button aria-current={tab === 'style' ? 'page' : undefined} onClick={() => setTab('style')}><Palette size={18}/> Style & links</button></nav><a href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer">View portfolio <ArrowUpRight size={16}/></a>{supabase && <button className="signout" disabled={signingOut} aria-busy={signingOut} onClick={signOut}>{signingOut ? <Loader size={16}/> : <LogOut size={16}/>} {signingOut ? 'Signing out…' : 'Sign out'}</button>}</aside><main className="admin-main"><header className="admin-header"><span>Your workspace</span><span className="admin-status"><span className="save-state">{dirty ? 'Unsaved changes' : <><Check size={14}/> Up to date</>}</span><ThemeToggle/></span></header><div className="admin-body"><div className="editor-title"><div><h1>{{ profile: 'Make it yours.', projects: 'Your selected work.', style: 'Set the tone.' }[tab]}</h1><p>{{ profile: 'A good introduction starts with you.', projects: 'Curate the projects you want people to remember.', style: 'Your colour, your services and where else to find you.' }[tab]}</p></div><button className="button secondary" onClick={download}><Download size={16}/> Export JSON</button></div>{!supabase && <div className="demo-banner"><b>Local demo</b><span>Changes stay in this browser. Connect Supabase to enable secure sign-in and publish changes for everyone. Setup instructions are in README.md.</span></div>}
      <form onSubmit={save} onInvalidCapture={e => { e.preventDefault(); const target = e.target as HTMLInputElement; setTab(target.closest(".project-editor") ? "projects" : target.closest(".style-panel") ? "style" : "profile"); toast.error("Please complete the required fields and check their format before saving."); requestAnimationFrame(() => target.focus()); }}><div hidden={tab !== 'profile'} className="editor-panel"><div className="panel-heading"><h2>Profile & hero</h2><p>The first things people see.</p></div><div className="field-grid"><label>Your name<input required maxLength={12} value={draft.name} onChange={e => field('name', e.target.value)}/><small>Up to 12 characters for the display headline.</small></label><label>Role<input required maxLength={80} value={draft.role} onChange={e => field('role', e.target.value)}/></label><label className="wide">Hero headline<input required maxLength={45} value={draft.headline} onChange={e => field('headline', e.target.value)}/></label><label className="wide">Introduction<textarea required rows={3} maxLength={400} value={draft.intro} onChange={e => field('intro', e.target.value)}/></label><label className="wide">About you<textarea required rows={4} maxLength={1200} value={draft.about} onChange={e => field('about', e.target.value)}/></label><label className="wide">Contact email<input required type="email" value={draft.email} onChange={e => field('email', e.target.value)}/></label><label className="wide">Availability<input maxLength={45} placeholder="Available for new projects" value={draft.availability} onChange={e => field('availability', e.target.value)}/><small>Shown at the top of the hero. Leave empty to hide it.</small></label></div></div>
      <div hidden={tab !== 'projects'}>{draft.projects.map((p, index) => <div className="editor-panel project-editor" key={p.id}><div className="panel-heading"><h2>{p.title || `Project ${index + 1}`}</h2><button type="button" className="delete-button" aria-label={`Delete ${p.title}`} onClick={() => deleteProject(p)}><Trash2 size={17}/></button></div><div className="field-grid"><label>Project title<input required value={p.title} maxLength={80} onChange={e => projectField(p.id, 'title', e.target.value)}/></label><label>Category<input required list="categories" value={p.category} maxLength={40} onChange={e => projectField(p.id, 'category', e.target.value)}/></label><label>Year<input required maxLength={4} pattern="[0-9]{4}" value={p.year} onChange={e => projectField(p.id, 'year', e.target.value)}/></label><label>Concept cover<select value={p.visual} onChange={e => projectField(p.id, 'visual', e.target.value as Project['visual'])}><option value="identity">Brand identity</option><option value="poster">Poster</option><option value="packaging">Packaging</option><option value="editorial">Editorial spread</option></select><small>Shown when there is no cover image.</small></label><fieldset {...dropZone(p, 'cover')}><legend>Cover image</legend><div className="media-row">{safeImage(p.image) && <div className="media-item"><figure className="media-thumb"><img src={safeImage(p.image)} alt=""/><button type="button" aria-label={`Remove ${p.title} cover`} onClick={() => removeCover(p)}><X size={15}/></button></figure><input aria-label={`Describe ${p.title} cover`} placeholder="Describe the image" maxLength={200} value={p.imageAlt} onChange={e => projectField(p.id, 'imageAlt', e.target.value)}/></div>}<UploadButton label={p.image ? 'Replace cover' : 'Upload cover'} busy={uploading === `${p.id}:cover`} onFiles={files => addImages(p, 'cover', files)}/></div><small>Choose a file or drop one here. Shown on the card and at the top of the project; about 4:3 works best. Without one, the concept cover is used. JPEG, PNG, WebP, GIF, AVIF or HEIC up to {MAX_UPLOAD_MB} MB.</small></fieldset><fieldset {...dropZone(p, 'gallery')}><legend>Gallery</legend><div className="media-row">{p.gallery.length > 0 && <ul className="media-list">{p.gallery.map((g, i) => safeImage(g.src) && <li className="media-item" key={`${g.src}#${p.gallery.slice(0, i).filter(x => x.src === g.src).length}`}><figure className="media-thumb"><img src={safeImage(g.src)} alt=""/><button type="button" aria-label={`Remove ${p.title} image ${i + 1}`} onClick={() => setGallery(p, gallery => gallery.filter((_, j) => j !== i))}><X size={15}/></button></figure><div className="media-order"><button type="button" aria-label={`Move ${p.title} image ${i + 1} earlier`} disabled={i === 0} onClick={() => moveGalleryImage(p, i, -1)}><ArrowLeft size={15}/></button><span>{i + 1}</span><button type="button" aria-label={`Move ${p.title} image ${i + 1} later`} disabled={i === p.gallery.length - 1} onClick={() => moveGalleryImage(p, i, 1)}><ArrowRight size={15}/></button></div><input aria-label={`Describe ${p.title} image ${i + 1}`} placeholder="Describe the image" maxLength={200} value={g.alt} onChange={e => setGallery(p, gallery => gallery.map((x, j) => j === i ? { ...x, alt: e.target.value } : x))}/></li>)}</ul>}<UploadButton multiple label="Add images" busy={uploading === `${p.id}:gallery`} onFiles={files => addImages(p, 'gallery', files)}/></div><small>Choose files or drop them here. Shown in this order below the project description. Descriptions are read out by screen readers.</small></fieldset><label className="wide">Description<textarea required rows={3} value={p.description} onChange={e => projectField(p.id, 'description', e.target.value)}/></label><label className="wide">Project URL (optional)<input type="url" placeholder="https://" value={p.url} onChange={e => projectField(p.id, 'url', e.target.value)}/></label></div></div>)}<datalist id="categories"><option>Branding</option><option>Print</option><option>Packaging</option><option>Editorial</option><option>Illustration</option><option>Typography</option></datalist><button type="button" className="add-project" onClick={addProject}><Plus size={18}/> Add project</button></div>
      <div hidden={tab !== 'style'} className="style-panel">
        <div className="editor-panel"><div className="panel-heading"><h2>Accent colour</h2><p>Used for your name, buttons, the contact panel and footer.</p></div><fieldset className="accent-picker"><legend className="visually-hidden">Accent colour</legend>{ACCENTS.map(a => <label key={a.value} className="swatch"><input type="radio" name="accent" value={a.value} checked={draft.accent === a.value} onChange={() => field('accent', a.value)}/><i style={{ background: a.value }}/>{a.name}</label>)}</fieldset><small>Every option keeps text readable in light and dark themes.</small></div>
        <div className="editor-panel"><div className="panel-heading"><h2>Services</h2><p>What you offer, listed under About.</p></div>{draft.services.map((s, i) => <div className="field-grid service-fields" key={i}><label>Service {i + 1}<input required maxLength={40} value={s.title} onChange={e => serviceField(i, 'title', e.target.value)}/></label><label>Description<textarea required rows={2} maxLength={200} value={s.text} onChange={e => serviceField(i, 'text', e.target.value)}/></label></div>)}</div>
        <div className="editor-panel"><div className="panel-heading"><h2>Profiles</h2><p>Shown under your email. Leave any empty to hide it.</p></div><div className="field-grid">{LINKS.map(k => <label key={k}>{LINK_LABELS[k]}<input type="url" placeholder="https://" value={draft.links[k]} onChange={e => linkField(k, e.target.value)}/></label>)}</div></div>
      </div>
      <div className="editor-actions"><div>{dirty ? 'Ready when you are.' : 'Your content is saved.'}</div><button className="button primary" disabled={busy || !dirty || uploading !== null} aria-busy={busy} type="submit">{busy ? <Loader/> : <Save size={17}/>}{busy ? 'Saving…' : saveLabel}</button></div></form></div></main></div>;
}
