import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import * as tus from 'tus-js-client'
import {
  Activity, Bell, Bookmark, Check, ChevronDown, CircleHelp, Clapperboard, Compass,
  Film, Gamepad2, Heart, Home, ImagePlus, LogIn, LogOut, Menu, MessageCircle,
  MoreHorizontal, Play, Plus, Search, Settings, ShieldCheck, Sparkles, Upload,
  UserRound, Video, X, Zap
} from 'lucide-react'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = supabaseUrl && supabaseKey && !supabaseKey.includes('PASTE_')
  ? createClient(supabaseUrl, supabaseKey) : null

const demoVideos = [
  { id:'demo1', title:'Building my dream Roblox house ✨', creator:'pixelmori', views:'12.8K', tag:'Builds', tint:'violet', thumb:'🏡', length:'0:42' },
  { id:'demo2', title:'The cleanest obby run ever?', creator:'cloudbyte', views:'8.2K', tag:'Obby', tint:'blue', thumb:'🌌', length:'0:28' },
  { id:'demo3', title:'Found a secret room…', creator:'mika.exe', views:'24.1K', tag:'Adventure', tint:'pink', thumb:'🗝️', length:'1:06' },
  { id:'demo4', title:'Avatar fit check 💜', creator:'starrykai', views:'5.6K', tag:'Avatars', tint:'cyan', thumb:'🪄', length:'0:19' },
]
async function fetchPublicVideos() {
  if (!supabase) return []
  const { data, error } = await supabase.from('stephi_videos').select('*').eq('visibility', 'public').order('created_at', { ascending:false }).limit(24)
  if (error) throw error
  return Promise.all((data || []).map(async video => {
    const { data: signed } = await supabase.storage.from('stephi-media').createSignedUrl(video.storage_key, 3600)
    return { ...video, playUrl: signed?.signedUrl || null }
  }))
}
const navItems = [
  { id:'home', label:'For you', icon:Home }, { id:'explore', label:'Explore', icon:Compass },
  { id:'shorts', label:'Shorts', icon:Zap }, { id:'editor', label:'Video editor', icon:Clapperboard },
  { id:'uploads', label:'Your uploads', icon:Film }, { id:'profile', label:'Profile', icon:UserRound },
]

function App() {
  const [tab, setTab] = useState('home')
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [videos, setVideos] = useState([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [search, setSearch] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [videoTitle, setVideoTitle] = useState('')
  const [videoDescription, setVideoDescription] = useState('')
  const [editorTitle, setEditorTitle] = useState('My first edit')
  const [editorProject, setEditorProject] = useState(null)
  const [profileBio, setProfileBio] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const fileInput = useRef(null)
  const videoInput = useRef(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    async function load() {
      try {
        const feedPromise = fetchPublicVideos()
        const profilePromise = user
          ? supabase.from('stephi_profiles').select('*').eq('id', user.id).maybeSingle()
          : Promise.resolve({ data:null })
        const [feed, profileResult] = await Promise.all([feedPromise, profilePromise])
        if (!active) return
        setVideos(feed)
        setProfile(profileResult.data)
        setProfileBio(profileResult.data?.bio || '')
      } catch (err) {
        if (active) setNotice(err.message || 'Could not load the video feed.')
      }
    }
    load()
    return () => { active = false }
  }, [user])

  const shownVideos = useMemo(() => {
    const list = videos.length ? videos : demoVideos
    return list.filter(v => (v.title || '').toLowerCase().includes(search.toLowerCase()))
  }, [videos, search])

  async function authenticate(e) {
    e.preventDefault()
    if (!supabase) { setNotice('Add your Supabase publishable key in the .env file first.'); return }
    setBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        if (data.user) {
          const handle = (username || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0,24)
          await supabase.from('stephi_profiles').upsert({ id:data.user.id, username:handle, display_name:username || handle }, { onConflict:'id' })
        }
        setNotice('Account created. Check your email if confirmation is enabled.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        setAuthOpen(false)
      }
    } catch (err) { setNotice(err.message || 'Sign in failed.') }
    finally { setBusy(false) }
  }

  async function signOut() { await supabase?.auth.signOut(); setUser(null); setProfile(null); setTab('home') }

  function chooseFile(file) {
    if (!file) return
    if (!file.type.startsWith('video/')) { setNotice('Choose a video file to continue.'); return }
    setSelectedFile(file)
    setVideoTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' '))
    setTab('uploads')
  }

  async function uploadVideo(e) {
    e.preventDefault()
    if (!supabase) { setNotice('Connect Supabase first using the .env file.'); return }
    if (!user) { setAuthOpen(true); return }
    if (!selectedFile) { setNotice('Choose a video from your device first.'); return }
    if (!videoTitle.trim()) { setNotice('Add a title for your video.'); return }
    setBusy(true); setProgress(0)
    try {
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() || 'mp4'
      const path = user.id + '/' + crypto.randomUUID() + '.' + ext
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Please sign in again before uploading.')
      await new Promise((resolve, reject) => {
        const upload = new tus.Upload(selectedFile, {
          endpoint: 'https://vnzoleijinkaorefifpe.storage.supabase.co/storage/v1/upload/resumable',
          retryDelays: [0, 3000, 5000, 10000, 20000],
          headers: { authorization: 'Bearer ' + session.access_token, apikey: supabaseKey },
          metadata: { bucketName:'stephi-media', objectName:path, contentType:selectedFile.type, cacheControl:'3600' },
          chunkSize: 6 * 1024 * 1024,
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          onError: reject,
          onProgress: (sent, total) => setProgress(Math.round(sent / total * 100)),
          onSuccess: resolve
        })
        upload.findPreviousUploads().then(previous => {
          if (previous.length) upload.resumeFromPreviousUpload(previous[0])
          upload.start()
        }).catch(reject)
      })
      const { data: signed, error: signedError } = await supabase.storage.from('stephi-media').createSignedUrl(path, 3600)
      if (signedError) throw signedError
      const { error } = await supabase.from('stephi_videos').insert({
        owner_id:user.id, title:videoTitle.trim(), description:videoDescription.trim(),
        storage_key:path, playback_url:signed.signedUrl, visibility:'public'
      })
      if (error) throw error
      setNotice('Your video has been uploaded!')
      setSelectedFile(null); setVideoDescription(''); setVideoTitle('')
      setVideos(await fetchPublicVideos())
    } catch (err) { setNotice(err.message || 'Upload failed. Check your connection and try again.') }
    finally { setBusy(false) }
  }

  async function saveProject(projectState) {
    if (!supabase || !user) { setAuthOpen(true); return }
    setBusy(true)
    try {
      const payload = { owner_id:user.id, title:editorTitle, aspect_ratio:projectState.aspectRatio || '16:9', project_state:projectState }
      const { data, error } = await supabase.from('editor_projects').insert(payload).select().single()
      if (error) throw error
      setEditorProject(data); setNotice('Editor project saved. Re-add local media files when reopening this project.')
    } catch (err) { setNotice(err.message || 'Could not save project.') }
    finally { setBusy(false) }
  }

  async function saveProfile(e) {
    e.preventDefault()
    if (!supabase || !user) return
    setBusy(true)
    try {
      const handle = profile?.username || (user.email || 'creator').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g,'')
      const { error } = await supabase.from('stephi_profiles').upsert({ id:user.id, username:handle, display_name:profile?.display_name || handle, bio:profileBio }, { onConflict:'id' })
      if (error) throw error
      setNotice('Profile saved.')
    } catch (err) { setNotice(err.message || 'Could not save profile.') }
    finally { setBusy(false) }
  }

  const currentName = profile?.display_name || profile?.username || user?.email?.split('@')[0] || 'Creator'
  const initials = currentName.slice(0,1).toUpperCase()

  return <div className="app-shell">
    <header className="topbar">
      <button className="mobile-menu icon-btn" onClick={() => setMobileNav(!mobileNav)} aria-label="Menu"><Menu size={20}/></button>
      <button className="brand" onClick={() => setTab('home')}><span className="brand-mark"><Play size={18} fill="currentColor"/></span><span>stephi</span></button>
      <div className="search-wrap"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search Roblox videos, creators..." /><kbd>⌘ K</kbd></div>
      <div className="top-actions"><button className="upload-top" onClick={() => { setTab('uploads'); if(!user) setAuthOpen(true) }}><Plus size={17}/> <span>Upload</span></button><button className="icon-btn" aria-label="Notifications"><Bell size={19}/></button>{user ? <button className="avatar small" onClick={()=>setTab('profile')}>{initials}</button> : <button className="sign-in" onClick={()=>setAuthOpen(true)}>Sign in</button>}</div>
    </header>

    <aside className={'sidebar '+(mobileNav?'open':'')}>
      <div className="side-label">DISCOVER</div>
      {navItems.slice(0,3).map(item=><button key={item.id} className={'nav-item '+(tab===item.id?'active':'')} onClick={()=>{setTab(item.id);setMobileNav(false)}}><item.icon size={19}/><span>{item.label}</span>{item.id==='shorts'&&<span className="new-dot"/>}</button>)}
      <div className="side-label side-gap">CREATE</div>
      {navItems.slice(3).map(item=><button key={item.id} className={'nav-item '+(tab===item.id?'active':'')} onClick={()=>{setTab(item.id);setMobileNav(false)}}><item.icon size={19}/><span>{item.label}</span></button>)}
      <div className="side-card"><div className="side-glow"><Sparkles size={18}/></div><b>Make something</b><p>Your next Roblox moment deserves the spotlight.</p><button onClick={()=>{setTab('editor');setMobileNav(false)}}>Open editor <span>↗</span></button></div>
      <div className="sidebar-bottom"><div className="avatar tiny">{initials}</div><div className="account-copy"><b>{currentName}</b><span>{user?'Your creator space':'Guest mode'}</span></div>{user?<button className="icon-btn" onClick={signOut} aria-label="Sign out"><LogOut size={16}/></button>:<button className="icon-btn" onClick={()=>setAuthOpen(true)} aria-label="Sign in"><LogIn size={16}/></button>}</div>
    </aside>

    <main className="main-content">
      {!supabase && <div className="setup-banner"><span><ShieldCheck size={17}/> Supabase connection needed</span><small>Add your publishable key to <code>.env</code> to enable accounts and uploads.</small></div>}
      {tab==='home' && <><section className="welcome-row"><div><div className="eyebrow"><span className="live-pulse"/> THE ROBLOX CREATOR COMMUNITY</div><h1>Your next favorite<br/><span>moment starts here.</span></h1><p>Discover gameplay, builds, funny moments and creators from across Roblox.</p><div className="hero-buttons"><button className="primary-btn" onClick={()=>setTab('explore')}><Compass size={17}/> Explore videos</button><button className="ghost-btn" onClick={()=>{setTab('uploads');if(!user)setAuthOpen(true)}}><Upload size={17}/> Share a moment</button></div></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="hero-cube">✦</div><div className="float-chip chip-top"><Activity size={14}/> Creator energy</div><div className="float-chip chip-bottom"><Gamepad2 size={15}/> Roblox moments</div></div></section>
      <section className="section-block"><div className="section-heading"><div><div className="eyebrow">HANDPICKED FOR YOU</div><h2>Trending moments <span className="heading-spark">✦</span></h2></div><button className="text-link" onClick={()=>setTab('explore')}>See all <span>→</span></button></div><div className="video-grid">{shownVideos.map((v,i)=><VideoCard key={v.id} video={v} index={i}/>)}</div>{shownVideos.length===0&&<div className="empty-state">No videos match that search yet.</div>}</section>
      <section className="creator-banner"><div className="creator-icon"><Sparkles size={22}/></div><div><b>Your creator journey starts with one upload.</b><p>Share a build, a funny moment, or your latest game discovery.</p></div><button onClick={()=>{setTab('uploads');if(!user)setAuthOpen(true)}}>Upload a video <Upload size={16}/></button></section></>}

      {(tab==='explore'||tab==='shorts') && <section className="page-section"><div className="eyebrow">{tab==='shorts'?'QUICK CLIPS':'FIND YOUR NEXT WATCH'}</div><h1>{tab==='shorts'?'Shorts':'Explore'}</h1><p className="page-subtitle">{tab==='shorts'?'Fast Roblox moments, one after another.':'Discover new creators, games and community moments.'}</p><div className={tab==='shorts'?'shorts-grid':'video-grid'}>{shownVideos.map((v,i)=><VideoCard key={v.id} video={v} index={i}/>)}</div></section>}

      {tab==='uploads' && <section className="page-section narrow-page"><div className="eyebrow">YOUR CREATOR STUDIO</div><h1>Upload a video</h1><p className="page-subtitle">Share your Roblox gameplay with the Stephi community.</p><form className="panel upload-panel" onSubmit={uploadVideo}><button type="button" className="dropzone" onClick={()=>fileInput.current?.click()}><span className="drop-icon"><ImagePlus size={25}/></span><b>{selectedFile?selectedFile.name:'Choose a video from your device'}</b><small>MP4, WebM or MOV · Uploads are stored privately in your account</small><span className="browse-btn">Browse files</span></button><input ref={fileInput} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={e=>chooseFile(e.target.files?.[0])}/><label>Video title<input value={videoTitle} onChange={e=>setVideoTitle(e.target.value)} placeholder="Give your video a title" maxLength={120}/></label><label>Description<textarea value={videoDescription} onChange={e=>setVideoDescription(e.target.value)} placeholder="What's happening in this video?" rows={3}/></label>{busy&&<div className="progress-wrap"><div className="progress-label"><span>Uploading video…</span><b>{progress}%</b></div><div className="progress-track"><div style={{width:progress+'%'}}/></div></div>}<button className="primary-btn full-btn" disabled={busy||!selectedFile}><Upload size={17}/>{busy?'Uploading…':'Publish video'}</button>{!user&&<p className="form-note">You'll need a Stephi account to publish.</p>}</form></section>}

      {tab==='editor' && <section className="page-section"><div className="eyebrow">CREATOR WORKSPACE</div><h1>Video editor</h1><p className="page-subtitle">Arrange clips, trim the moments you want, and add an audio track.</p><EditorWorkspace title={editorTitle} setTitle={setEditorTitle} onSave={saveProject} busy={busy} saved={editorProject}/></section>}

      {tab==='profile' && <section className="page-section narrow-page"><div className="eyebrow">YOUR SPACE</div><h1>Creator profile</h1><p className="page-subtitle">Make your Stephi profile yours.</p>{user?<form className="panel profile-panel" onSubmit={saveProfile}><div className="profile-head"><div className="avatar profile-avatar">{initials}</div><div><b>{currentName}</b><span>@{profile?.username || user.email?.split('@')[0]}</span></div><span className="verified-pill"><Check size={13}/> Creator</span></div><label>Bio<textarea rows={4} value={profileBio} onChange={e=>setProfileBio(e.target.value)} placeholder="Tell people what you create…"/></label><button className="primary-btn full-btn" disabled={busy}>Save profile</button><div className="roblox-link"><Gamepad2 size={20}/><div><b>Roblox account</b><span>Official account verification will be added with Roblox OAuth.</span></div><span className="coming-soon">COMING SOON</span></div></form>:<div className="panel sign-in-panel"><div className="avatar profile-avatar">?</div><h3>Sign in to see your profile</h3><p>Your uploads, saved edits and creator details will live here.</p><button className="primary-btn" onClick={()=>setAuthOpen(true)}>Sign in / Create account</button></div>}</section>}

      {notice&&<div className="toast" role="status"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}
    </main>

    {authOpen&&<div className="modal-backdrop" onClick={()=>setAuthOpen(false)}><div className="auth-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setAuthOpen(false)}><X size={19}/></button><div className="brand modal-brand"><span className="brand-mark"><Play size={17} fill="currentColor"/></span><span>stephi</span></div><div className="eyebrow">WELCOME TO THE COMMUNITY</div><h2>{authMode==='login'?'Welcome back':'Create your account'}</h2><p>{authMode==='login'?'Pick up where you left off.':'Make a home for your Roblox moments.'}</p><form onSubmit={authenticate}>{authMode==='signup'&&<label>Username<input required value={username} onChange={e=>setUsername(e.target.value)} placeholder="yourname"/></label>}<label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" required minLength={6} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></label><button className="primary-btn full-btn" disabled={busy}>{busy?'Please wait…':authMode==='login'?'Sign in':'Create account'}</button></form><div className="auth-switch">{authMode==='login'?"New to Stephi?":"Already have an account?"} <button onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'Create account':'Sign in'}</button></div></div></div>}
  </div>
}


function EditorWorkspace({ title, setTitle, onSave, busy, saved }) {
  const [clips, setClips] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [audio, setAudio] = useState(null)
  const [aspectRatio, setAspectRatio] = useState('16:9')
  const [resolution, setResolution] = useState('1080p')
  const [volume, setVolume] = useState(80)
  const [playing, setPlaying] = useState(false)
  const [localMessage, setLocalMessage] = useState('Add one or more video clips to begin.')
  const picker = useRef(null)
  const audioPicker = useRef(null)
  const player = useRef(null)
  const audioPlayer = useRef(null)
  const selected = clips.find(c => c.id === selectedId) || clips[0] || null

  function addClips(files) {
    const additions = Array.from(files || []).filter(file => file.type.startsWith('video/')).map(file => ({
      id: crypto.randomUUID(), file, url: URL.createObjectURL(file), name: file.name,
      duration: 0, trimStart: 0, trimEnd: 0
    }))
    if (!additions.length) { setLocalMessage('Choose video files to add to the timeline.'); return }
    setClips(old => [...old, ...additions])
    setSelectedId(old => old || additions[0].id)
    setLocalMessage(additions.length + ' clip' + (additions.length === 1 ? '' : 's') + ' added. Trim and arrange them below.')
  }
  function updateClip(id, patch) {
    setClips(old => old.map(c => c.id === id ? { ...c, ...patch } : c))
  }
  function removeClip(id) {
    setClips(old => {
      const target = old.find(c => c.id === id)
      if (target) URL.revokeObjectURL(target.url)
      const next = old.filter(c => c.id !== id)
      setSelectedId(next[0]?.id || null)
      return next
    })
    setPlaying(false)
  }
  function moveClip(index, delta) {
    setClips(old => {
      const next = [...old], target = index + delta
      if (target < 0 || target >= next.length) return old
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }
  function addAudio(file) {
    if (!file || !file.type.startsWith('audio/')) { setLocalMessage('Choose an audio file.'); return }
    setAudio({ file, url: URL.createObjectURL(file), name: file.name })
    setLocalMessage('Audio track added. Use the preview controls to listen.')
  }
  function previewClip() {
    if (!selected || !player.current) return
    player.current.currentTime = selected.trimStart || 0
    player.current.play().then(() => setPlaying(true)).catch(() => setLocalMessage('Tap play on the preview to start playback.'))
  }
  function handleTimeUpdate() {
    if (selected && player.current && player.current.currentTime >= (selected.trimEnd || selected.duration)) {
      player.current.pause()
      setPlaying(false)
    }
  }
  function save() {
    onSave({
      version: 2, aspectRatio, resolution, clips: clips.map(({id,name,duration,trimStart,trimEnd}) => ({id,name,duration,trimStart,trimEnd})),
      audio: audio ? { name: audio.name, volume } : null, updatedAt: new Date().toISOString()
    })
  }

  useEffect(() => () => {
    clips.forEach(c => URL.revokeObjectURL(c.url))
    if (audio?.url) URL.revokeObjectURL(audio.url)
  }, [])

  return <div className="editor-layout editor-layout-full">
    <div className="panel editor-preview">
      <div className="preview-top"><span><span className="status-dot"/> LIVE PREVIEW</span><span>{aspectRatio} · {resolution}</span></div>
      <div className="real-preview">
        {selected ? <video ref={player} src={selected.url} controls playsInline onLoadedMetadata={e => {
          const duration = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0
          updateClip(selected.id, { duration, trimEnd: selected.trimEnd || duration })
        }} onTimeUpdate={handleTimeUpdate} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} /> :
          <div className="preview-empty"><div className="preview-play"><Play size={24} fill="currentColor"/></div><b>Your edit preview</b><small>Add clips from your device to see them here.</small></div>}
      </div>
      <div className="editor-action-row">
        <button className="primary-btn" onClick={previewClip} disabled={!selected}><Play size={15}/> Play selected clip</button>
        <button className="ghost-btn" onClick={() => picker.current?.click()}><Plus size={15}/> Add video clips</button>
        <input ref={picker} type="file" accept="video/*" multiple hidden onChange={e => { addClips(e.target.files); e.target.value = '' }}/>
      </div>
      <div className="timeline-head"><b>Timeline · {clips.length} clips</b><span>{clips.reduce((n,c) => n + Math.max(0,(c.trimEnd || c.duration) - c.trimStart),0).toFixed(1)}s total</span></div>
      <div className="editor-track-list">
        <div className="editor-track-label">VIDEO</div>
        <div className="editor-clip-track">{clips.length ? clips.map((clip,index) => <div key={clip.id} className={'editor-clip '+(clip.id===selectedId?'selected':'')} onClick={() => setSelectedId(clip.id)}><b>{index+1}. {clip.name}</b><span>{Math.max(0,(clip.trimEnd || clip.duration)-clip.trimStart).toFixed(1)} sec</span><div className="clip-controls"><button onClick={e=>{e.stopPropagation();moveClip(index,-1)}} disabled={index===0}>←</button><button onClick={e=>{e.stopPropagation();moveClip(index,1)}} disabled={index===clips.length-1}>→</button><button onClick={e=>{e.stopPropagation();removeClip(clip.id)}}>×</button></div></div>) : <div className="track-empty">Add video clips to build your timeline</div>}</div>
        <div className="editor-track-label">AUDIO</div>
        <div className="audio-lane">{audio ? <div className="audio-clip"><b>{audio.name}</b><span>{volume}% volume</span><button onClick={() => { URL.revokeObjectURL(audio.url); setAudio(null) }}>Remove</button></div> : <button className="audio-add" onClick={() => audioPicker.current?.click()}>＋ Add an audio file</button>}</div>
        <input ref={audioPicker} type="file" accept="audio/*" hidden onChange={e=>{addAudio(e.target.files?.[0]);e.target.value=''}}/>
      </div>
      {audio && <div className="audio-tools"><label>Audio volume <b>{volume}%</b><input type="range" min="0" max="100" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label><audio ref={audioPlayer} src={audio.url} controls onVolumeChange={e=>{e.currentTarget.volume=volume/100}} /></div>}
      <p className="form-note">{localMessage} Media stays in this browser session until uploaded or saved elsewhere.</p>
    </div>
    <div className="panel editor-settings">
      <div className="tool-title"><Clapperboard size={18}/> Edit settings</div>
      <label>Project name<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100}/></label>
      <label>Aspect ratio<select value={aspectRatio} onChange={e=>setAspectRatio(e.target.value)}><option>16:9</option><option>9:16</option><option>1:1</option><option>4:3</option></select></label>
      <label>Resolution<select value={resolution} onChange={e=>setResolution(e.target.value)}><option>720p</option><option>1080p</option><option>1440p</option><option>4K</option></select></label>
      {selected ? <><div className="tool-title">Trim selected clip</div><label>Start · {selected.trimStart.toFixed(1)}s<input type="range" min="0" max={Math.max(0,selected.duration)} step="0.1" value={Math.min(selected.trimStart,selected.duration)} onChange={e=>{const value=Number(e.target.value);updateClip(selected.id,{trimStart:value,trimEnd:Math.max(value,selected.trimEnd)})}}/></label><label>End · {selected.trimEnd.toFixed(1)}s<input type="range" min={selected.trimStart} max={Math.max(selected.trimStart,selected.duration)} step="0.1" value={Math.max(selected.trimStart,selected.trimEnd)} onChange={e=>updateClip(selected.id,{trimEnd:Number(e.target.value)})}/></label><button className="ghost-btn full-btn" onClick={()=>{if(player.current)player.current.currentTime=selected.trimStart;setPlaying(false)}}>Jump to trim start</button></> : <p className="form-note">Select a clip to adjust its in and out points.</p>}
      <button className="primary-btn full-btn" onClick={save} disabled={busy}><Check size={16}/> {busy?'Saving…':'Save project'}</button>
      {saved && <p className="saved-note">Last saved · {saved.title}</p>}
      <p className="form-note">Saving stores your edit settings and clip names. Video files remain on your device; re-add them when reopening. Export rendering is the next stage.</p>
    </div>
  </div>
}

function VideoCard({video,index}) {
  const [playing,setPlaying] = useState(false)
  const isDemo = String(video.id).startsWith('demo')
  const thumbClass = isDemo ? 'thumb-'+(video.tint||'violet') : 'thumb-real'
  return <article className="video-card">
    <div className={'video-thumb '+thumbClass}>
      {playing && video.playUrl
        ? <video src={video.playUrl} controls autoPlay playsInline onEnded={()=>setPlaying(false)} />
        : <button className="thumb-hit" onClick={()=>video.playUrl?setPlaying(true):setPlaying(!playing)} aria-label={'Play '+video.title}>
            {isDemo?<><div className="thumb-shape shape-a"/><div className="thumb-shape shape-b"/><span className="thumb-emoji">{video.thumb}</span></>:video.thumbnail_url?<img src={video.thumbnail_url} alt="Video thumbnail"/>:<span className="thumb-emoji"><Gamepad2 size={42}/></span>}
            <span className="duration">{video.duration_seconds?Math.floor(video.duration_seconds/60)+':'+String(Math.floor(video.duration_seconds%60)).padStart(2,'0'):video.length||'0:30'}</span><span className="play-overlay"><Play size={23} fill="currentColor"/></span>{playing&&!video.playUrl&&<span className="playing-label">Preview only</span>}
          </button>}
    </div>
    <div className="video-meta"><div className="creator-avatar">{(video.owner_id||video.creator||'S').slice(0,1).toUpperCase()}</div><div className="video-copy"><b>{video.title}</b><span>{video.creator?'@'+video.creator:'Stephi creator'} · {video.views||'New upload'}</span></div><button className="more-btn" aria-label="More"><MoreHorizontal size={18}/></button></div>
  </article>
}

export default App
