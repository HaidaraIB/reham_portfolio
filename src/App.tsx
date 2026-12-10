import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ArrowRight, X } from 'lucide-react';
import Hero, { nameStyle } from './components/Hero';
import { LoadingScreen } from './components/Loader';
import ThemeToggle from './components/ThemeToggle';
import { applyAccent, initialContent, isContent, LINK_LABELS, LINKS, safeImage, safeUrl, STORAGE_KEY, withDefaults } from './data';
import type { Content, Project } from './data';
import { supabase } from './client';
import Admin from './Admin';
import { lockScroll, usePageMotion, useProjectMotion, useSmoothScroll } from './motion';

/** Original code-drawn concept covers, used until a project has its own cover image. */
export function ProjectArt({ visual }: { visual: Project['visual'] }) {
  return <div className={`project-art art-${visual}`} aria-hidden="true">
    {visual === 'identity' && <div className="identity-set"><div className="id-letterhead"><b className="id-mark">B<i>&amp;</i></b><span>Bloom &amp; Co.<br/>Florist since today</span><i className="id-rule"/><i className="id-rule short"/><i className="id-rule"/></div><div className="id-card"><b className="id-mark">B<i>&amp;</i></b><span>bloom &amp; co.</span></div><div className="id-swatches"><i/><i/><i/></div></div>}
    {visual === 'poster' && <div className="poster-sheet"><span className="poster-meta">Film season · 01—12 · Late screenings</span><div className="poster-word"><span>NIGHT</span><span>INDEX</span></div><i className="poster-dot"/><span className="poster-meta bottom">Doors 23:00<b>No. 04</b></span></div>}
    {visual === 'packaging' && <div className="pack-set"><div className="pack-box"><span className="pack-brand">Saltwater</span><i className="pack-waves"/><span className="pack-note">Flaky sea salt · 250 g</span></div><div className="pack-jar"><i className="pack-lid"/><span>S.</span></div></div>}
    {visual === 'editorial' && <div className="mag-spread"><div className="mag-page"><span className="mag-folio">Margins — Issue 07</span><h3>The quiet<br/><i>between</i><br/>things.</h3><span className="mag-folio">p. 24</span></div><div className="mag-page right"><i className="mag-image"/><div className="mag-cols"><i/><i/><i/><i/><i/><i/></div></div></div>}
  </div>;
}

/** The project's own cover image when it has a valid one, otherwise the concept artwork. */
function Cover({ project, alt = '' }: { project: Project; alt?: string }) {
  const src = safeImage(project.image);
  return src ? <img className="project-art project-image" src={src} alt={alt} loading="lazy" decoding="async"/> : <ProjectArt visual={project.visual}/>;
}

function Line({ children }: { children: React.ReactNode }) {
  return <span className="line"><span className="line-in">{children}</span></span>;
}

function Portfolio({ content }: { content: Content }) {
  const [filter, setFilter] = useState('All work');
  const [selected, setSelected] = useState<Project | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useSmoothScroll(); usePageMotion(); useProjectMotion(filter);
  useEffect(() => { if (selected) dialog.current?.showModal(); lockScroll(Boolean(selected)); }, [selected]);
  useEffect(() => applyAccent(content.accent), [content.accent]);
  const links = LINKS.filter(key => safeUrl(content.links[key]));
  const categories = ['All work', ...new Set(content.projects.map(p => p.category))];
  const projects = content.projects.filter(p => filter === 'All work' || p.category === filter);
  return <><a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header"><div className="header-bar wrap"><a className="wordmark" href={import.meta.env.BASE_URL} aria-label={`${content.name} home`}>{content.name.toLowerCase()}<span>.</span></a><nav aria-label="Main navigation"><a href="#work">Work</a><a href="#about">About</a><a href="#contact">Let's talk</a><ThemeToggle/></nav></div><div className="scroll-progress" aria-hidden="true"/></header>
    <main id="main"><Hero content={content}/>
      <section id="work" className="work-section" aria-labelledby="work-heading"><div className="wrap">
        <div className="section-heading"><h2 id="work-heading"><Line>Selected work</Line><span className="count">({content.projects.length})</span></h2><p className="reveal">A few ideas, brought to life.</p></div>
        <div className="work-tools reveal"><div className="filters" aria-label="Filter projects">{categories.map(category => <button key={category} aria-pressed={filter === category} onClick={() => setFilter(category)}>{category}</button>)}</div>{content.projects.every(p => !safeImage(p.image)) && <p className="sample-note">Concept projects · Sample portfolio content</p>}</div>
        <div className="project-grid">{projects.map((project, i) => <article className="project" key={project.id} style={{ '--i': i } as React.CSSProperties}><div className="project-card">
          <div className="project-meta"><div className="project-index"><span>{String(i + 1).padStart(2, '0')}</span><span>{project.year}</span></div><div><h3><button onClick={() => setSelected(project)}>{project.title}</button></h3><p className="project-category">{project.category}</p><p className="project-description">{project.description}</p></div></div>
          <button className="project-open" onClick={() => setSelected(project)} aria-label={`View ${project.title} project`}><Cover project={project}/><span className="project-arrow"><ArrowUpRight size={22}/></span></button>
        </div></article>)}</div>
        {projects.length === 0 && <p>No projects in this category yet.</p>}
      </div></section>
      <section className="about-section" id="about" aria-labelledby="about-heading">
        <h2 className="about-title" id="about-heading"><span className="about-line-a">Curiosity first.</span><span className="about-line-b">Details always.</span></h2>
        <div className="wrap">
          <div className="about-grid"><aside className="about-aside"><p className="about-tag reveal">About</p><p className="about-note reveal">I care about how a product works just as much as how it looks. Every project starts with listening. Then sketches, type and colour, refined until the idea reads at a glance, on a screen, a shelf or a wall.</p></aside><p className="about-lead">{content.about.split(/\s+/).map((word, i) => <span className="word" key={i}>{word} </span>)}</p></div>
          <ol className="services">{content.services.map(({ title, text }, i) => <li className="service reveal" key={i}><span className="service-index">{String(i + 1).padStart(2, '0')}</span><h3>{title}</h3><p>{text}</p></li>)}</ol>
        </div>
      </section>
      <section id="contact" className="contact-section"><div className="contact-panel"><div className="wrap contact-inner"><p className="reveal">Have something in mind?</p><div className="contact-row"><h2><Line>Let's make it</Line><Line>something good.</Line></h2><a className="contact-circle" href={`mailto:${content.email}`} aria-label={`Email ${content.name}`}><ArrowUpRight/></a></div><a className="email-link" href={`mailto:${content.email}`}>{content.email}</a>{links.length > 0 && <ul className="social-links" aria-label="Elsewhere">{links.map(key => <li key={key}><a href={safeUrl(content.links[key])} target="_blank" rel="noreferrer">{LINK_LABELS[key]} <ArrowUpRight size={16}/></a></li>)}</ul>}</div></div></section>
    </main>
    <footer className="site-footer"><div className="wrap footer-bar"><p>© {new Date().getFullYear()} {content.name}</p><span>Designed with intention. Built with care.</span></div><div className="footer-name" aria-hidden="true" style={nameStyle(content.name)}><span>{content.name}.</span></div></footer>
    <dialog ref={dialog} data-lenis-prevent className="project-dialog" aria-labelledby="project-title" onCancel={() => setSelected(null)} onClose={() => setSelected(null)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>{selected && <><button autoFocus className="dialog-close" aria-label="Close project" onClick={() => dialog.current?.close()}><X/></button><Cover project={selected} alt={selected.imageAlt || `${selected.title}, cover`}/><div className="dialog-copy"><p>{selected.category} · {selected.year}{!safeImage(selected.image) && ' · Concept project'}</p><h2 id="project-title">{selected.title}</h2><p>{selected.description}</p>{safeUrl(selected.url) && <a className="button primary" href={safeUrl(selected.url)} target="_blank" rel="noreferrer">Visit project <ArrowRight size={18}/></a>}</div>
      {selected.gallery.some(g => safeImage(g.src)) && <div className="dialog-gallery">{selected.gallery.filter(g => safeImage(g.src)).map((g, i) => <img key={i} src={safeImage(g.src)} alt={g.alt || `${selected.title}, image ${i + 1}`} loading="lazy" decoding="async"/>)}</div>}</>}</dialog>
  </>;
}

export default function App() {
  const [content, setContent] = useState<Content>(initialContent);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (supabase) {
      supabase.from('portfolio').select('content').eq('id', 1).maybeSingle().then(({ data, error }) => { if (!active) return; if (error || (data && !isContent(data.content))) setError('Content could not be loaded. Please refresh to try again.'); else if (data && isContent(data.content)) setContent(withDefaults(data.content)); setLoading(false); }, () => { if (active) { setError('Content could not be loaded. Please refresh to try again.'); setLoading(false); } });
    } else { try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); if (isContent(saved)) setContent(withDefaults(saved)); } catch { /* Storage may be unavailable; the default portfolio remains usable. */ } setLoading(false); }
    return () => { active = false; };
  }, []);
  if (loading) return <LoadingScreen label="Loading portfolio…"/>;
  if (error) return <main className="loading" role="alert">{error}<button onClick={() => location.reload()}>Try again</button></main>;
  return location.pathname.replace(/\/$/, '') === `${import.meta.env.BASE_URL}admin` ? <Admin content={content} onSave={setContent}/> : <Portfolio content={content}/>;
}
